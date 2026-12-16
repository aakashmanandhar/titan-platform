import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import BodyFigure from "../components/BodyFigure";
import CompositionChart from "../components/CompositionChart";
import Segmented from "../components/Segmented";
import TopBar, { type ScreenProps } from "../components/TopBar";
import { rfm } from "../lib/body";
import { useSnapshot, type Exercise, type Food, type Powder } from "../lib/data";
import { planCalories, project, type Activity, type Goal } from "../lib/energyBalance";
import { buildMeals, buildProgram } from "../lib/programs";
import { useProfile } from "../lib/profile";

type View = "projection" | "training" | "meals";

const GOALS: { value: Goal; label: string }[] = [
  { value: "fat_loss", label: "Lose fat" },
  { value: "recomposition", label: "Recompose" },
  { value: "muscle_gain", label: "Build muscle" },
  { value: "maintenance", label: "Maintain" },
];
const ACTIVITIES: { value: Activity; label: string }[] = [
  { value: "sedentary", label: "Mostly sitting" },
  { value: "light", label: "Light" },
  { value: "moderate", label: "Moderate" },
  { value: "very", label: "Very active" },
];

export default function Plan({ go }: ScreenProps) {
  const { profile: p, update } = useProfile();
  const [view, setView] = useState<View>("projection");
  const [weeks, setWeeks] = useState(16);
  const [training, setTraining] = useState(true);
  const [cursor, setCursor] = useState(16);
  const [playing, setPlaying] = useState(false);

  const bf = p.bodyFatPct ?? Math.max(rfm(p.sex, p.heightCm, p.waistCm), 5);
  const person = { sex: p.sex, age: p.age, heightCm: p.heightCm, weightKg: p.weightKg, bodyFatPct: bf, activity: p.activity };
  const targets = useMemo(() => planCalories(person, p.goal), [p, bf]);
  const series = useMemo(
    () => project(person, targets.dailyKcal, weeks, training, training ? targets.proteinPerKg : 1.2),
    [targets, weeks, training],
  );

  useEffect(() => setCursor(weeks), [weeks, p.goal, training]);

  // The one orchestrated animation in the app: play the transformation week by week.
  const raf = useRef(0);
  useEffect(() => {
    if (!playing) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setCursor(weeks);
      setPlaying(false);
      return;
    }
    let start = 0;
    const from = cursor >= weeks ? 0 : cursor;
    const dur = 3200 * ((weeks - from) / weeks);
    const tick = (t: number) => {
      if (!start) start = t;
      const k = Math.min((t - start) / Math.max(dur, 1), 1);
      setCursor(Math.round(from + (weeks - from) * k));
      if (k < 1) raf.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing]);

  const now = series[0];
  const at = series[Math.min(cursor, series.length - 1)];
  const dW = at.weightKg - now.weightKg;
  const dF = at.fatKg - now.fatKg;
  const dL = at.leanKg - now.leanKg;
  const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "");

  return (
    <div className="screen">
      <TopBar title="Plan" go={go} />
      <Segmented<View> label="Plan view" value={view} onChange={setView}
        options={[{ value: "projection", label: "Projection" }, { value: "training", label: "Training" }, { value: "meals", label: "Meals" }]} />

      <section className="panel" aria-labelledby="goal-title" style={{ display: "grid", gap: 14 }}>
        <h2 id="goal-title" className="visually-hidden">Goal and activity</h2>
        <div className="chips" role="group" aria-label="Goal">
          {GOALS.map((g) => <button key={g.value} className="chip" aria-pressed={p.goal === g.value} onClick={() => update({ goal: g.value })}>{g.label}</button>)}
        </div>
        <div className="chips" role="group" aria-label="Activity level">
          {ACTIVITIES.map((a) => <button key={a.value} className="chip" aria-pressed={p.activity === a.value} onClick={() => update({ activity: a.value })}>{a.label}</button>)}
        </div>
        <div className="readouts">
          <div className="readout"><span className="value num">{targets.dailyKcal.toLocaleString()}<small>kcal</small></span><span className="label">Eat each day</span></div>
          <div className="readout"><span className="value num">{targets.proteinG}<small>g</small></span><span className="label">Protein ({targets.proteinPerKg} g/kg)</span></div>
          <div className="readout"><span className="value num">{targets.tdee.toLocaleString()}<small>kcal</small></span><span className="label">You burn now</span></div>
        </div>
        {!p.saved && <p className="small muted">Using example measurements. <button className="chip" style={{ minHeight: 30 }} onClick={() => go("body")}>Add yours</button></p>}
      </section>

      {view === "projection" && (
        <div className="plan-grid">
          <section className="panel" aria-labelledby="proj-title" style={{ display: "grid", gap: 18 }}>
            <div className="panel-head" style={{ marginBottom: 0 }}>
              <h2 id="proj-title">If you follow it for {weeks} weeks</h2>
            </div>
            <div className="compare">
              <figure>
                <BodyFigure sex={p.sex} heightCm={p.heightCm} fatKg={now.fatKg} leanKg={now.leanKg} label="Today" />
                <figcaption><b>{now.weightKg.toFixed(1)} kg</b>Today · {now.bodyFatPct.toFixed(1)}% fat</figcaption>
              </figure>
              <figure>
                <BodyFigure sex={p.sex} heightCm={p.heightCm} fatKg={at.fatKg} leanKg={at.leanKg} label={`Week ${at.week}`} />
                <figcaption><b>{at.weightKg.toFixed(1)} kg</b>Week {at.week} · {at.bodyFatPct.toFixed(1)}% fat</figcaption>
              </figure>
            </div>
            <div className="player">
              <button className="btn btn-primary" onClick={() => setPlaying((v) => !v)} aria-label={playing ? "Pause" : "Play the transformation"}>
                {playing ? <Pause size={20} /> : cursor >= weeks ? <RotateCcw size={20} /> : <Play size={20} />}
              </button>
              <input type="range" min={0} max={weeks} value={cursor} aria-label="Week" onChange={(e) => { setPlaying(false); setCursor(+e.target.value); }} />
              <span className="small num" style={{ minWidth: 44, textAlign: "right" }}>W{cursor}</span>
            </div>
            <div className="readouts">
              <div className="readout"><span className="value num">{sign(dW)}{Math.abs(dW).toFixed(1)}<small>kg</small></span><span className="label">Weight</span></div>
              <div className="readout"><span className="value num tone-warn">{sign(dF)}{Math.abs(dF).toFixed(1)}<small>kg</small></span><span className="label">Fat mass</span></div>
              <div className="readout"><span className="value num tone-ok">{sign(dL)}{Math.abs(dL).toFixed(1)}<small>kg</small></span><span className="label">Lean mass</span></div>
            </div>
          </section>

          <section className="panel" aria-labelledby="chart-title" style={{ display: "grid", gap: 14 }}>
            <div className="panel-head" style={{ marginBottom: 0 }}>
              <h2 id="chart-title">Week by week</h2>
              <div className="legend"><span><i style={{ background: "var(--lean)" }} />Lean</span><span><i style={{ background: "var(--fat)" }} />Fat</span></div>
            </div>
            <CompositionChart weeks={series} cursor={Math.min(cursor, series.length - 1)} />
            <label className="field"><span>Length: {weeks} weeks</span>
              <input type="range" min={4} max={52} value={weeks} onChange={(e) => setWeeks(+e.target.value)} />
            </label>
            <label style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44 }}>
              <input type="checkbox" checked={training} onChange={(e) => setTraining(e.target.checked)} style={{ width: 20, height: 20, accentColor: "var(--action)" }} />
              <span>Strength training 3+ times a week with the protein target</span>
            </label>
            <p className="small muted">Estimated with an energy-balance model (Hall, 2011). Real results vary with sleep, stress and how closely you follow the plan.</p>
          </section>
        </div>
      )}

      {view === "training" && <Training goal={p.goal} />}
      {view === "meals" && <Meals proteinG={targets.proteinG} kcal={targets.dailyKcal} diet={p.diet} onDiet={(diet) => update({ diet })} />}
    </div>
  );
}

function Training({ goal }: { goal: Goal }) {
  const lib = useSnapshot<Exercise[]>("exercises.json");
  const [bodyweight, setBodyweight] = useState(false);
  if (lib.loading) return <div className="skeleton" style={{ height: 240 }} />;
  if (!lib.data) return <p className="muted">The exercise library is being refreshed. Check back shortly.</p>;
  const prog = buildProgram(goal, lib.data, bodyweight);
  return (
    <>
      <div className="chips" role="group" aria-label="Equipment">
        <button className="chip" aria-pressed={!bodyweight} onClick={() => setBodyweight(false)}>Gym</button>
        <button className="chip" aria-pressed={bodyweight} onClick={() => setBodyweight(true)}>No equipment</button>
      </div>
      <div className="grid-2">
        {prog.days.map((d) => (
          <section key={d.name} className="panel">
            <div className="panel-head"><h3>{d.name}</h3><span className="small muted">{prog.sets} sets × {prog.reps}</span></div>
            {d.exercises.length ? (
              <ul className="plain-list workout">
                {d.exercises.map((e, i) => (
                  <li key={`${e.exercise_id}-${i}`}>
                    <span><b style={{ fontWeight: 600 }}>{e.exercise_name}</b><br /><span className="small muted">{e.primary_muscles.split("|").filter(Boolean).slice(0, 2).join(", ") || e.category}</span></span>
                    <span className="small muted" style={{ textAlign: "right" }}>{e.equipment.split("|")[0]}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="small muted">No matching exercises for this filter.</p>}
          </section>
        ))}
      </div>
      <p className="small muted">Plus {prog.cardio.toLowerCase()}. Exercise library from wger (CC-BY-SA).</p>
    </>
  );
}

function Meals({ proteinG, kcal, diet, onDiet }: { proteinG: number; kcal: number; diet: "any" | "vegetarian" | "vegan"; onDiet: (d: "any" | "vegetarian" | "vegan") => void }) {
  const foods = useSnapshot<Food[]>("foods.json");
  const powders = useSnapshot<Powder[]>("powders.json");
  if (foods.loading) return <div className="skeleton" style={{ height: 240 }} />;
  if (!foods.data) return <p className="muted">Food data is being refreshed. Check back shortly.</p>;
  const meals = buildMeals(proteinG, foods.data, diet);
  const fromProtein = meals.reduce((s, m) => s + m.kcal, 0);
  const pw = (powders.data ?? []).filter((x) => x.kcal_per_25g_protein);
  const medianPowder = pw.length ? [...pw].sort((a, b) => a.kcal_per_25g_protein! - b.kcal_per_25g_protein!)[Math.floor(pw.length / 2)] : null;
  return (
    <>
      <div className="chips" role="group" aria-label="Diet">
        {(["any", "vegetarian", "vegan"] as const).map((d) => (
          <button key={d} className="chip" aria-pressed={diet === d} onClick={() => onDiet(d)}>{d === "any" ? "Everything" : d[0].toUpperCase() + d.slice(1)}</button>
        ))}
      </div>
      <section className="panel" aria-labelledby="meals-title">
        <div className="panel-head"><h2 id="meals-title">Hit {proteinG} g of protein</h2><span className="small muted num">{fromProtein} of {kcal.toLocaleString()} kcal</span></div>
        <ul className="plain-list workout">
          {meals.map((m) => (
            <li key={m.name}>
              <span><b style={{ fontWeight: 600 }}>{m.name}</b><br /><span className="small muted">{m.food ? `${m.grams} g ${m.food.food_name.split(",").slice(0, 2).join(",").toLowerCase()}` : "Add a protein source"}</span></span>
              <span className="num" style={{ textAlign: "right" }}>{m.target} g<br /><span className="small muted">{m.kcal} kcal</span></span>
            </li>
          ))}
        </ul>
        <p className="small muted" style={{ marginTop: 12 }}>Fill the remaining calories with vegetables, fruit, whole grains and healthy fats.</p>
      </section>
      <section className="panel" aria-labelledby="fvp-title">
        <div className="panel-head"><h2 id="fvp-title">Food or powder?</h2></div>
        <p className="small muted" style={{ marginBottom: 12 }}>Calories needed to get 25 g of protein.</p>
        <div style={{ display: "grid", gap: 10 }}>
          {[...foods.data.slice(0, 5).map((f) => ({ name: f.food_name.split(",")[0], kcal: Math.round((25 / f.protein_g_100g) * f.energy_kcal_100g) })),
            ...(medianPowder ? [{ name: "Typical protein powder", kcal: Math.round(medianPowder.kcal_per_25g_protein!) }] : [])]
            .sort((a, b) => a.kcal - b.kcal)
            .map((r) => (
              <div key={r.name} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 180px) 1fr 64px", gap: 12, alignItems: "center" }}>
                <span className="small">{r.name}</span>
                <div style={{ height: 10, background: "var(--surface-2)", borderRadius: 5 }}>
                  <div style={{ width: `${Math.min(r.kcal / 4, 100)}%`, height: "100%", borderRadius: 5, background: r.name.includes("powder") ? "var(--action)" : "var(--lean)" }} />
                </div>
                <span className="small num" style={{ textAlign: "right" }}>{r.kcal} kcal</span>
              </div>
            ))}
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>Foods from USDA FoodData Central.</p>
      </section>
    </>
  );
}
