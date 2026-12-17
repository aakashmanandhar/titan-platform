import { ArrowLeft, Check, Info, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { navigate } from "../app/router";
import { usePlatform } from "../app/platform";
import { bmi, bmiCategory, bodyFatBand, waistToHeight } from "../domain/body";
import { ACTIVITY, project, rmr, type Activity, type Goal } from "../domain/energyBalance";
import { GOAL_HINT, GOAL_LABEL, PACE, person, targetsFor } from "../domain/targets";
import { estimateBodyFat, type BodyFatResult } from "../lib/api";
import { logWeight, set, today, useStore, type Pace, type Profile } from "../store/store";
import { LineChart } from "../ui/Chart";
import { Badge, Button, Card, Disclaimer, MetricTile, NumberField, Segmented, type Tone } from "../ui/core";
import { Page } from "../ui/Page";
import { toast } from "../ui/Toast";

const ACTIVITY_LABEL: Record<Activity, { label: string; hint: string }> = {
  sedentary: { label: "Mostly sitting", hint: "Desk job, little walking" },
  light: { label: "Lightly active", hint: "Some walking, 1–3 workouts a week" },
  moderate: { label: "Active", hint: "On your feet a lot or 3–5 workouts a week" },
  very: { label: "Very active", hint: "Physical job or hard training most days" },
};
const TONE: Record<"ok" | "warn" | "alert", Tone> = { ok: "good", warn: "caution", alert: "risk" };

function useBodyFat(d: Profile) {
  const [bf, setBf] = useState<BodyFatResult | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    setBusy(true);
    const t = setTimeout(async () => {
      const r = await estimateBodyFat({ sex: d.sex, age: d.age, height_cm: d.heightCm, weight_kg: d.weightKg, waist_cm: d.waistCm });
      if (alive) { setBf(r); setBusy(false); }
    }, 500);
    return () => { alive = false; clearTimeout(t); };
  }, [d.sex, d.age, d.heightCm, d.weightKg, d.waistCm]);
  return { bf, busy };
}

export default function CalculatorScreen() {
  const saved = useStore("profile");
  const platform = usePlatform();
  const [d, setD] = useState<Profile>(saved);
  const patch = (p: Partial<Profile>) => setD((x) => ({ ...x, ...p }));
  const { bf, busy } = useBodyFat(d);
  const withBf: Profile = bf ? { ...d, bodyFatPct: bf.body_fat_pct, bodyFatLow: bf.low, bodyFatHigh: bf.high, bodyFatMethod: bf.offline ? "Waist formula (offline)" : "Titan model (NHANES DXA)" } : d;

  const save = () => {
    set("profile", { ...withBf, setupDone: true, programStart: saved.setupDone ? saved.programStart : today() });
    if (!saved.setupDone || Math.abs(saved.weightKg - d.weightKg) > 0.05) logWeight(d.weightKg);
    toast("Saved to your profile. Your targets are updated.");
    navigate("/today");
  };

  const props = { d, patch, withBf, bf, busy, save };
  return platform === "mobile" ? <Wizard {...props} /> : <TwoPane {...props} />;
}

interface Props { d: Profile; patch: (p: Partial<Profile>) => void; withBf: Profile; bf: BodyFatResult | null; busy: boolean; save: () => void }

/* ---------- inputs, shared by both layouts ---------- */
function YouFields({ d, patch }: Pick<Props, "d" | "patch">) {
  return (
    <div className="stack">
      <Segmented label="Sex" block value={d.sex} onChange={(sex) => patch({ sex })} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} />
      <NumberField label="Age" unit="years" value={d.age} onChange={(age) => patch({ age })} min={18} max={90} />
    </div>
  );
}
function BodyFields({ d, patch }: Pick<Props, "d" | "patch">) {
  return (
    <div className="stack">
      <NumberField label="Height" unit="cm" value={d.heightCm} onChange={(heightCm) => patch({ heightCm })} min={130} max={220} />
      <NumberField label="Weight" unit="kg" value={d.weightKg} onChange={(weightKg) => patch({ weightKg })} min={35} max={250} step={0.1} decimals={1} />
      <NumberField label="Waist" unit="cm" value={d.waistCm} onChange={(waistCm) => patch({ waistCm })} min={50} max={180} step={0.5} decimals={1}
        hint="Measure at the navel, relaxed, after breathing out." />
    </div>
  );
}
function ActivityFields({ d, patch }: Pick<Props, "d" | "patch">) {
  return (
    <div className="choice-list" role="radiogroup" aria-label="Activity level">
      {(Object.keys(ACTIVITY) as Activity[]).map((a) => (
        <button key={a} type="button" role="radio" aria-checked={d.activity === a} className={`choice${d.activity === a ? " is-on" : ""}`} onClick={() => patch({ activity: a })}>
          <span className="choice-main"><span className="choice-title">{ACTIVITY_LABEL[a].label}</span><span className="small muted">{ACTIVITY_LABEL[a].hint}</span></span>
          <span className="choice-dot" aria-hidden="true">{d.activity === a && <Check size={14} strokeWidth={2.5} />}</span>
        </button>
      ))}
    </div>
  );
}
function GoalFields({ d, patch }: Pick<Props, "d" | "patch">) {
  return (
    <div className="stack">
      <div className="choice-list" role="radiogroup" aria-label="Goal">
        {(Object.keys(GOAL_LABEL) as Goal[]).map((g) => (
          <button key={g} type="button" role="radio" aria-checked={d.goal === g} className={`choice${d.goal === g ? " is-on" : ""}`} onClick={() => patch({ goal: g })}>
            <span className="choice-main"><span className="choice-title">{GOAL_LABEL[g]}</span><span className="small muted">{GOAL_HINT[g]}</span></span>
            <span className="choice-dot" aria-hidden="true">{d.goal === g && <Check size={14} strokeWidth={2.5} />}</span>
          </button>
        ))}
      </div>
      {(d.goal === "fat_loss" || d.goal === "muscle_gain") && (
        <Segmented<Pace> label="Pace" block value={d.pace} onChange={(pace) => patch({ pace })}
          options={(Object.keys(PACE) as Pace[]).map((p) => ({ value: p, label: PACE[p].label }))} />
      )}
    </div>
  );
}

/* ---------- results ---------- */
function Results({ withBf, bf, busy, compact }: Pick<Props, "withBf" | "bf" | "busy"> & { compact?: boolean }) {
  const p = withBf;
  const b = bmi(p.weightKg, p.heightCm);
  const cat = bmiCategory(b);
  const whtr = waistToHeight(p.waistCm, p.heightCm);
  const t = targetsFor(p);
  const bmr = Math.round(rmr(p.sex, p.age, p.heightCm, p.weightKg));
  const weeks = useMemo(() => {
    try { return t.blocked ? [] : project(person(p), t.kcal, 16, true, t.proteinPerKg); } catch { return []; }
  }, [p, t.kcal, t.blocked, t.proteinPerKg]);
  const end = weeks[weeks.length - 1];
  return (
    <div className="stack">
      <div className="tiles results-tiles">
        <MetricTile label="Body fat (estimate)" value={<span className="metric">{busy && !bf ? "…" : (p.bodyFatPct ?? 0).toFixed(1)}</span>} unit="%"
          hint={bf ? `Likely ${bf.low}–${bf.high}% · ${bodyFatBand(p.sex, bf.body_fat_pct)}` : "Estimating…"} />
        <MetricTile label="BMI" value={<span className="metric">{b.toFixed(1)}</span>} tone={TONE[cat.tone]} hint={cat.label} />
        <MetricTile label="Calories at rest" value={<span className="metric">{bmr.toLocaleString()}</span>} unit="kcal" hint="Mifflin–St Jeor" />
        <MetricTile label="Daily burn" value={<span className="metric">{t.tdee.toLocaleString()}</span>} unit="kcal" hint={`× ${ACTIVITY[p.activity]} for activity`} />
      </div>
      {t.blocked ? (
        <div className="callout callout-caution" role="note"><Info size={18} aria-hidden="true" /><p>{t.blocked}</p></div>
      ) : (
        <Card title={`Your ${GOAL_LABEL[p.goal].toLowerCase()} targets`} action={t.floored ? <Badge tone="caution">At the safe floor</Badge> : undefined}>
          <div className="target-row">
            <div><span className="metric-xl t-energy">{t.kcal.toLocaleString()}</span><span className="small muted"> kcal a day</span></div>
            <div><span className="metric-xl t-protein">{t.proteinG}</span><span className="small muted"> g protein</span></div>
            <div><span className="metric">{t.carbsG}</span><span className="small muted"> g carbs · </span><span className="metric">{t.fatG}</span><span className="small muted"> g fat</span></div>
          </div>
          {!compact && weeks.length > 1 && (
            <div className="stack" style={{ "--gap": "var(--s-2)", marginTop: "var(--s-5)" } as React.CSSProperties}>
              <div className="row-between small"><span className="muted">Projected weight, 16 weeks</span><span className="num strong">{end.weightKg.toFixed(1)} kg · {end.bodyFatPct.toFixed(1)}% body fat</span></div>
              <LineChart label="Projected weight over 16 weeks" height={180} xTitle="Week" xFormat={(v) => `W${v}`} yFormat={(v) => v.toFixed(1)}
                series={[{ label: "Weight", color: "var(--brand)", points: weeks.map((w) => ({ x: w.week, y: w.weightKg })), area: true }]} />
            </div>
          )}
          {compact && end && <p className="small muted" style={{ marginTop: "var(--s-3)" }}>In 16 weeks: about <span className="num strong">{end.weightKg.toFixed(1)} kg</span> and <span className="num strong">{end.bodyFatPct.toFixed(1)}%</span> body fat.</p>}
        </Card>
      )}
      <p className="small muted">Waist-to-height <span className="num strong">{whtr.toFixed(2)}</span>{whtr >= 0.5 ? ": above 0.5, keeping your waist below half your height lowers health risk." : ": under 0.5, the usual healthy cut-off."}</p>
    </div>
  );
}

/* ---------- web & tablet: inputs left, results right ---------- */
function TwoPane(p: Props) {
  return (
    <Page title="Calculator" subtitle="Your energy needs, a body-fat estimate and daily targets. Only these measurements are sent for the body-fat estimate, and nothing is stored on the server." actions={<Button variant="primary" icon={Save} onClick={p.save}>Save to my profile</Button>}>
      <div className="grid">
        <div className="span-5 stack calc-inputs">
          <Card title="You"><YouFields {...p} /></Card>
          <Card title="Body"><BodyFields {...p} /></Card>
          <Card title="Activity"><ActivityFields {...p} /></Card>
          <Card title="Goal"><GoalFields {...p} /></Card>
        </div>
        <div className="span-7 calc-results"><Results {...p} /><Disclaimer /></div>
      </div>
    </Page>
  );
}

/* ---------- phone: one question group per step ---------- */
const STEPS = ["You", "Body", "Activity", "Goal", "Results"] as const;
function Wizard(p: Props) {
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  const go = (n: number) => {
    const run = () => setStep(n);
    document.documentElement.dataset.navDir = n > step ? "push" : "pop";
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(run);
    else run();
    window.scrollTo({ top: 0 });
  };
  return (
    <Page title={STEPS[step] === "Results" ? "Your numbers" : "Calculator"} subtitle={`Step ${step + 1} of ${STEPS.length}`}>
      <div className="wizard">
        <div className="wizard-progress" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-label="Setup progress">
          {STEPS.map((s, i) => <span key={s} className={i <= step ? "is-on" : ""} />)}
        </div>
        <div className="wizard-step" style={{ viewTransitionName: "wizard-step" }}>
          {step === 0 && <YouFields {...p} />}
          {step === 1 && <BodyFields {...p} />}
          {step === 2 && <ActivityFields {...p} />}
          {step === 3 && <GoalFields {...p} />}
          {step === 4 && <><Results {...p} compact /><Disclaimer /></>}
        </div>
        <div className={`wizard-bar${step === 0 ? " is-first" : ""}`}>
          {step > 0 && <Button icon={ArrowLeft} onClick={() => go(step - 1)} aria-label="Previous step" />}
          {last ? <Button variant="primary" icon={Save} block onClick={p.save}>Save to my profile</Button>
            : <Button variant="primary" block onClick={() => go(step + 1)}>Continue</Button>}
        </div>
      </div>
    </Page>
  );
}
