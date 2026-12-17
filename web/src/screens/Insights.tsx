import { Activity, Brain, CalendarDays, Dumbbell, Flame, FlaskConical, Gauge, Lightbulb, Scale, Sparkles, Target, TrendingUp, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { usePlatform } from "../app/platform";
import {
  assignPhenotype, consistency, correlation, dayNum, etaTo, forecast, measuredMaintenance, rateOf, strengthTrend, trendWeight, weeklySets,
  type PhenotypeModel,
} from "../domain/analytics";
import { tdee } from "../domain/energyBalance";
import { dayTotals } from "../domain/meals";
import { startSample } from "../domain/sample";
import { bodyFatOf, GOAL_LABEL, person } from "../domain/targets";
import { SCHEDULE } from "../domain/training";
import { usePlan } from "../domain/usePlan";
import { useSnapshot } from "../lib/data";
import { update, useStore } from "../store/store";
import { LineChart } from "../ui/Chart";
import { Badge, Button, Card, Disclaimer, EmptyState, Ic, NumberField } from "../ui/core";
import { EmptyArt } from "../ui/art";
import { Page } from "../ui/Page";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/Toast";
import { BarList, Heatmap } from "../ui/Viz";

const fmtDay = (n: number) => new Date(n * 86_400_000).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const signed = (v: number, d = 2) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}`;

interface Finding { icon: typeof Lightbulb; title: string; body: string; tone?: "good" | "caution" | "info" }

export default function Insights() {
  const plan = usePlan();
  const platform = usePlatform();
  const weights = useStore("weights");
  const meals = useStore("meals");
  const sessions = useStore("sessions");
  const settings = useStore("settings");
  const pheno = useSnapshot<PhenotypeModel>("phenotypes.json");
  const card = useSnapshot<{ metrics: { n_train: number; n_test: number } }>("body_fat_model_card.json");
  const { profile, targets } = plan;
  const [goalSheet, setGoalSheet] = useState(false);
  const mobile = platform === "mobile";

  const a = useMemo(() => {
    const trend = trendWeight(weights);
    const rate = rateOf(trend);
    const fc = rate ? forecast(rate, 56) : [];
    const intake = new Map<number, number>();
    // only fully logged days: a day with a missing meal would read as a low-intake day
    for (const [date, ids] of Object.entries(meals)) {
      if (ids.length < 4) continue;
      const d = dayNum(date);
      const wd = (new Date(d * 86_400_000).getUTCDay() + 6) % 7;
      const dayMeals = plan.week[wd] ?? [];
      intake.set(d, dayTotals(dayMeals.filter((m) => ids.includes(m.id))).kcal);
    }
    const protein = Object.entries(meals).map(([date, ids]) => {
      const wd = (new Date(dayNum(date) * 86_400_000).getUTCDay() + 6) % 7;
      return dayTotals((plan.week[wd] ?? []).filter((m) => ids.includes(m.id))).protein;
    });
    const maint = measuredMaintenance(intake, trend);
    const days = consistency(meals, sessions, SCHEDULE[profile.trainingDays], 84);
    const sets = weeklySets(sessions, plan.exercises, 7);
    const strength = strengthTrend(sessions);
    return { trend, rate, fc, maint, days, sets, strength, protein, intake };
  }, [weights, meals, sessions, plan.week, plan.exercises, profile.trainingDays]);

  const formulaTdee = Math.round(tdee(person(profile)));
  const bf = bodyFatOf(profile);
  const type = pheno.data ? assignPhenotype(pheno.data, profile.sex, bf, profile.weightKg, profile.heightCm, profile.waistCm) : null;
  const goal = profile.goalWeightKg ?? (a.rate ? +(a.rate.lastTrend + (targets.weeklyChangeKg < 0 ? -5 : 3)).toFixed(1) : undefined);
  const eta = a.rate && goal != null ? etaTo(a.rate, goal) : null;

  const findings = useMemo<Finding[]>(() => {
    const out: Finding[] = [];
    if (a.rate) {
      const planned = targets.weeklyChangeKg;
      const diff = a.rate.kgPerWeek - planned;
      out.push(Math.abs(diff) < 0.1
        ? { icon: Target, tone: "good", title: "Right on plan", body: `Your trend moves ${signed(a.rate.kgPerWeek)} kg a week; the plan expects ${signed(planned)}.` }
        : { icon: Gauge, tone: "info", title: diff < 0 ? "Faster than planned" : "Slower than planned", body: `Trend ${signed(a.rate.kgPerWeek)} kg a week vs ${signed(planned)} planned. ${diff < 0 ? "Fine for now; keep protein high to protect muscle." : "Give it two weeks before changing anything; water hides progress."}` });
    }
    const wk = a.days.filter((d) => (new Date(d.day * 86_400_000).getUTCDay() + 6) % 7 < 5);
    const we = a.days.filter((d) => (new Date(d.day * 86_400_000).getUTCDay() + 6) % 7 >= 5);
    const avg = (xs: typeof a.days) => xs.reduce((s, d) => s + d.score, 0) / Math.max(1, xs.length);
    if (we.length && avg(wk) - avg(we) > 0.12) out.push({ icon: CalendarDays, tone: "caution", title: "Weekends slip", body: `Consistency is ${Math.round(avg(wk) * 100)}% on weekdays and ${Math.round(avg(we) * 100)}% at weekends. Planning one weekend meal ahead usually closes most of the gap.` });
    // weeks with more workouts vs weekly trend change
    if (a.trend.length > 35) {
      const byWeek: { n: number; dw: number }[] = [];
      for (let end = a.trend[a.trend.length - 1].day; end - 7 >= a.trend[0].day; end -= 7) {
        const t1 = a.trend.find((p) => p.day === end)?.trend, t0 = a.trend.find((p) => p.day === end - 7)?.trend;
        if (t1 == null || t0 == null) continue;
        byWeek.push({ n: sessions.filter((s) => { const d = dayNum(s.date); return d > end - 7 && d <= end; }).length, dw: t1 - t0 });
      }
      const r = correlation(byWeek.map((x) => x.n), byWeek.map((x) => x.dw));
      if (r != null && r < -0.3) out.push({ icon: Dumbbell, tone: "good", title: "Training weeks go better", body: `Across ${byWeek.length} weeks, weeks with more workouts also had more weight loss (correlation ${r.toFixed(2)}). A pattern in your data, not proof of cause.` });
    }
    if (a.strength) {
      const p = a.strength.points;
      const gain = (p[p.length - 1].e1rm / p[0].e1rm - 1) * 100;
      if (gain > 2) out.push({ icon: TrendingUp, tone: "good", title: "Getting stronger while losing", body: `Estimated one-rep max on ${a.strength.name} is up ${gain.toFixed(0)}% since ${fmtDay(p[0].day)}. Strength holding in a deficit suggests you're keeping muscle.` });
    }
    if (a.protein.length >= 7) {
      const hit = a.protein.filter((g) => g >= targets.proteinG * 0.9).length / a.protein.length;
      out.push({ icon: Flame, tone: hit >= 0.7 ? "good" : "caution", title: `Protein target met on ${Math.round(hit * 100)}% of logged days`, body: hit >= 0.7 ? "That's the habit that protects muscle most in a deficit." : "Adding one protein-rich snack on busy days is the easiest fix." });
    }
    if (a.maint && Math.abs(a.maint.kcal - formulaTdee) > 120) out.push({ icon: Brain, tone: "info", title: "Your burn differs from the formula", body: `Measured from your logs, you burn about ${a.maint.kcal.toLocaleString()} kcal a day vs ${formulaTdee.toLocaleString()} from the formula. You can use the measured figure for your targets.` });
    return out.slice(0, 5);
  }, [a, targets.weeklyChangeKg, targets.proteinG, sessions, formulaTdee]);

  const loadDemo = async () => {
    await startSample();
    toast("Sample data loaded: 10 weeks of weigh-ins, meals and workouts.", "info");
  };

  if (weights.length < 10) {
    return (
      <Page title="Insights" subtitle="Patterns in your own logs, computed on this device.">
        <Card>
          <EmptyState art={<EmptyArt kind="weights" />} title="Insights need about two weeks of logs"
            action={<div className="row wrap" style={{ justifyContent: "center" }}>
              <Button variant="primary" icon={FlaskConical} onClick={loadDemo}>Explore with sample data</Button>
              <Button to="/today?log=weight" icon={Scale}>Log today's weight</Button>
            </div>}>
            Weigh in a few times a week and tick off meals and workouts. Titan then shows your true weight trend, a forecast, your measured calorie burn, consistency and strength. Or load ten weeks of sample data to see it all now; your own data is set aside and comes back when you leave sample mode.
          </EmptyState>
        </Card>
      </Page>
    );
  }

  const trendSeries = a.trend.map((p) => ({ x: p.day, y: p.trend }));
  const rawSeries = a.trend.filter((p) => p.raw != null).map((p) => ({ x: p.day, y: p.raw! }));
  const cutoff = a.trend.length ? a.trend[a.trend.length - 1].day - (mobile ? 42 : 70) : 0;

  return (
    <Page title="Insights" subtitle={`${GOAL_LABEL[profile.goal]} · computed on this device from ${weights.length} weigh-ins, ${Object.keys(meals).length} days of meals and ${sessions.length} workouts`}>
      <div className="grid insights">
        {/* trend + forecast */}
        <Card className="span-8" title="Weight trend and forecast" action={<Button size="sm" onClick={() => setGoalSheet(true)}>{goal != null ? `Goal ${goal} kg` : "Set goal"}</Button>}>
          <div className="stack">
            <div className="trend-head">
              <div><span className="label">True weight</span><span className="metric">{a.rate?.lastTrend.toFixed(1) ?? "…"}<span className="unit">kg</span></span></div>
              <div><span className="label">Rate</span><span className="metric">{a.rate ? signed(a.rate.kgPerWeek) : "…"}<span className="unit">kg/wk</span></span>
                {a.rate && <span className="small muted num">±{(1.28 * a.rate.se).toFixed(2)} (80%)</span>}</div>
              <div><span className="label">Goal reached</span><span className="metric">{eta ? fmtDay(eta) : "—"}</span>
                <span className="small muted">{eta ? `in about ${Math.round((eta - a.rate!.lastDay) / 7)} weeks` : goal != null ? "not at this rate" : ""}</span></div>
            </div>
            <LineChart label="Daily weigh-ins, smoothed trend and an 8-week forecast with an 80% band" height={mobile ? 220 : 280}
              yFormat={(v) => v.toFixed(1)} xFormat={fmtDay}
              series={[
                { label: "Weigh-ins", color: "var(--muted)", points: rawSeries.filter((p) => p.x >= cutoff), dots: true },
                { label: "Trend", color: "var(--brand)", points: trendSeries.filter((p) => p.x >= cutoff) },
                ...(a.fc.length ? [{ label: "Forecast", color: "var(--brand)", dashed: true, points: a.fc.map((f) => ({ x: f.day, y: f.mid })) }] : []),
              ]}
              ranges={a.fc.length ? [{ label: "80% range", color: "var(--brand)", lo: a.fc.map((f) => ({ x: f.day, y: f.lo })), hi: a.fc.map((f) => ({ x: f.day, y: f.hi })) }] : []}
              band={goal != null ? { y0: goal - 0.15, y1: goal + 0.15, label: `Goal ${goal} kg` } : undefined} />
            <p className="small muted">The trend smooths day-to-day water swings (exponential average). The forecast extends the last four weeks; the shaded band shows where 8 in 10 outcomes would fall.</p>
          </div>
        </Card>

        <Card className="span-4 findings" title="What your data says" action={<Ic icon={Sparkles} size={18} className="t-energy" />}>
          {findings.length ? (
            <ul className="finding-list">
              {findings.map((f) => (
                <li key={f.title} className={`finding tone-${f.tone ?? "info"}`}>
                  <span className="finding-ic"><Ic icon={f.icon} size={18} /></span>
                  <div><div className="strong">{f.title}</div><p className="small muted">{f.body}</p></div>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">Keep logging; findings appear once there are a few weeks to compare.</p>}
        </Card>

        {/* measured maintenance */}
        <Card className="span-4" title="Measured calorie burn" action={a.maint && <Badge tone={a.maint.confidence === "high" ? "good" : "info"} icon={false}>{a.maint.confidence} confidence</Badge>}>
          {a.maint ? (
            <div className="stack">
              <div><span className="metric-xl">{a.maint.kcal.toLocaleString()}</span><span className="small muted"> kcal a day</span></div>
              <BarList label="Measured burn compared with the formula" unit="" rows={[
                { label: "Measured", value: a.maint.kcal, note: `${a.maint.loggedDays} logged days` },
                { label: "Formula", value: formulaTdee, note: "Mifflin-St Jeor × activity" },
              ]} max={Math.max(a.maint.kcal, formulaTdee) * 1.08} />
              <p className="small muted">Average intake on {a.maint.loggedDays} fully logged days ({a.maint.intake.toLocaleString()} kcal) plus the energy behind your trend's change over {a.maint.days} days (7,700 kcal per kg).</p>
              {profile.tdeeOverride
                ? <Button size="sm" icon={Undo2} onClick={() => { update("profile", { tdeeOverride: undefined }); toast("Targets use the formula again."); }}>Use the formula again</Button>
                : <Button size="sm" variant="primary" icon={Gauge} onClick={() => { update("profile", { tdeeOverride: a.maint!.kcal }); toast(`Targets now use your measured burn of ${a.maint!.kcal.toLocaleString()} kcal.`); }}>Use measured burn for targets</Button>}
            </div>
          ) : <p className="small muted">Needs at least 10 fully logged days (all four meals) and 2 weeks of weigh-ins in the last 4 weeks.</p>}
        </Card>

        {/* body type */}
        <Card className="span-4" title="Your body-composition type">
          {type ? (
            <div className="stack">
              <div className="strong type-name">{type.label}</div>
              <p className="small muted">Nearest of {pheno.data!.phenotypes.length} groups found by clustering {card.data ? (card.data.metrics.n_train + card.data.metrics.n_test).toLocaleString() : "thousands of"} US adults' DXA scans (k-means on body fat, lean-mass index and waist-to-height). {Math.round(type.population_share * 100)}% of adults are in this group.</p>
              <dl className="kv">
                <dt>Your lean-mass index</dt><dd className="num">{type.lmi.toFixed(1)} kg/m² (group average {type.centroid.lmi.toFixed(1)})</dd>
                <dt>Group's usual focus</dt><dd>{GOAL_LABEL[type.program_focus as keyof typeof GOAL_LABEL] ?? "Performance"}</dd>
                {type.runnerUp && <><dt>Next closest</dt><dd>{type.runnerUp}</dd></>}
              </dl>
              <p className="small muted">A description of proportions, not a judgement. Based on your body-fat estimate.</p>
            </div>
          ) : <p className="small muted">{pheno.loading ? "Loading…" : "Available after the next data refresh."}</p>}
        </Card>

        {/* training volume */}
        <Card className="span-4" title="Sets this week" action={<Ic icon={Dumbbell} size={18} className="muted" />}>
          <div className="stack">
            <BarList label="Working sets per body part in the last 7 days, with the 10 to 20 set range most people grow on" target={[10, 20]}
              rows={a.sets.map((s) => ({ label: s.part, value: s.sets }))} max={24} />
            <p className="small muted">Shaded: 10–20 hard sets a week per muscle group, where most people build or keep muscle.</p>
          </div>
        </Card>

        {/* consistency */}
        <Card className="span-7" title="Consistency, last 12 weeks" action={<Ic icon={Activity} size={18} className="muted" />}>
          <Heatmap label="Daily consistency over 12 weeks: meals logged and planned workouts done" days={a.days}
            describe={(d) => {
              const x = a.days.find((y) => y.day === d.day)!;
              return `${new Date(d.day * 86_400_000).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}: ${x.meals} of 4 meals${x.planned ? `, workout ${x.trained ? "done" : "missed"}` : x.trained ? ", extra workout" : ", rest day"} · ${Math.round(x.score * 100)}%`;
            }} />
        </Card>

        {/* strength */}
        <Card className="span-5" title={a.strength ? `Strength: ${a.strength.name}` : "Strength"}>
          {a.strength ? (
            <div className="stack">
              <LineChart label={`Estimated one-rep max for ${a.strength.name} by session`} height={180} xFormat={fmtDay} yFormat={(v) => `${Math.round(v)}`}
                series={[{ label: "Estimated 1RM (kg)", color: "var(--energy)", points: a.strength.points.map((p) => ({ x: p.day, y: p.e1rm })) }]} />
              <p className="small muted">Best set per session, converted with the Epley formula (kg × (1 + reps ÷ 30)).</p>
            </div>
          ) : <p className="small muted">Log weights in workout mode to see strength trends.</p>}
        </Card>

        <div className="span-12">
          <Disclaimer>Patterns in your own logs, computed on this device. Correlations show what moved together, not what caused what. {settings.sample && "You're viewing sample data."}</Disclaimer>
        </div>
      </div>

      <Sheet open={goalSheet} onClose={() => setGoalSheet(false)} title="Goal weight" snaps={[0.5, 0.9]}>
        <GoalForm initial={goal ?? profile.weightKg} onSave={(kg) => { update("profile", { goalWeightKg: kg }); setGoalSheet(false); toast(`Goal set to ${kg} kg.`); }} />
      </Sheet>
    </Page>
  );
}

function GoalForm({ initial, onSave }: { initial: number; onSave: (kg: number) => void }) {
  const [kg, setKg] = useState(initial);
  return (
    <div className="stack">
      <NumberField label="Goal weight" unit="kg" value={kg} onChange={setKg} min={35} max={250} step={0.5} decimals={1}
        hint="Titan forecasts when your trend reaches it. Pick a point on the way; you can always move it." />
      <Button variant="primary" onClick={() => onSave(kg)}>Save goal</Button>
    </div>
  );
}

