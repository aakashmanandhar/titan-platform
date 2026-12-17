import { Calculator, Check, ChevronRight, Dumbbell, Flame, Lightbulb, Plus, Scale, Target, TrendingDown, TrendingUp, Utensils } from "lucide-react";
import { useMemo, useState } from "react";
import { setQuery, useQuery } from "../app/router";
import { usePlatform } from "../app/platform";
import { bmi } from "../domain/body";
import { prettyFood } from "../domain/meals";
import { coachTip } from "../domain/tips";
import { bodyFatOf, GOAL_LABEL } from "../domain/targets";
import { useToday } from "../domain/usePlan";
import { logWeight, toggleMeal, today, update, useStore } from "../store/store";
import { LineChart } from "../ui/Chart";
import { Badge, Button, Card, Disclaimer, EmptyState, Ic, ListRow, MetricTile, NumberField, Skeleton } from "../ui/core";
import { EmptyArt } from "../ui/art";
import { Page } from "../ui/Page";
import { InstallCard } from "../ui/InstallCard";
import { RingLegend, Rings, type RingSpec } from "../ui/Ring";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/Toast";

const RANGE_DAYS = { "7d": 7, "30d": 30, "90d": 90, "1y": 365 } as const;
const dayNum = (d: string) => Math.round(new Date(`${d}T12:00:00`).getTime() / 86_400_000);
const fmtDay = (n: number) => new Date(n * 86_400_000).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export default function Today() {
  const t = useToday();
  const platform = usePlatform();
  const weights = useStore("weights");
  const range = useStore("settings").range;
  const q = useQuery();
  const { profile, targets } = t;

  const rings: RingSpec[] = [
    { label: "Calories", value: t.eaten.kcal, max: targets.kcal, color: "var(--energy)", display: `${Math.round(t.eaten.kcal)} / ${targets.kcal} kcal` },
    { label: "Protein", value: t.eaten.protein, max: targets.proteinG, color: "var(--protein)", display: `${Math.round(t.eaten.protein)} / ${targets.proteinG} g` },
    { label: "Workout", value: t.trainedToday ? 1 : 0, max: 1, color: "var(--brand)", display: t.workout ? (t.trainedToday ? "Done" : "Not yet") : "Rest day" },
  ];

  const series = useMemo(() => {
    const from = dayNum(today()) - RANGE_DAYS[range];
    return weights.map((w) => ({ x: dayNum(w.date), y: w.kg })).filter((p) => p.x >= from);
  }, [weights, range]);
  const last = weights[weights.length - 1];
  const first = series[0];
  const change = last && first && series.length > 1 ? +(last.kg - first.y).toFixed(1) : null;
  const tip = coachTip(profile, targets, weights, t.sessions, t.eaten.protein);
  const date = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <Page title="Today" subtitle={date} actions={<Button variant={platform === "mobile" ? "ghost" : "primary"} icon={Scale} aria-label="Log weight" onClick={() => setQuery({ log: "weight" })}>{platform === "mobile" ? "" : "Log weight"}</Button>}>
      <div className="grid">
        {platform === "mobile" && profile.setupDone && <InstallCard />}
        {!profile.setupDone && (
          <Card className="span-12 setup-card">
            <div className="setup">
              <div className="stack" style={{ "--gap": "var(--s-2)" } as React.CSSProperties}>
                <h2 className="title">Set up Titan in two minutes</h2>
                <p className="muted">Your age, height, weight and waist give Titan your daily energy, a body-fat estimate and targets. They stay on this device.</p>
              </div>
              <Button variant="primary" icon={Calculator} to="/calculator">Start setup</Button>
            </div>
          </Card>
        )}

        <Card className="span-4 today-rings" title="Today's targets">
          <div className="rings-wrap">
            <Rings rings={rings} size={platform === "mobile" ? 168 : 196} center={
              <div className="ring-center">
                <span className="metric ring-big">{Math.max(0, targets.kcal - Math.round(t.eaten.kcal))}</span>
                <span className="small muted">kcal left</span>
              </div>
            } />
            <RingLegend rings={rings} />
          </div>
        </Card>

        <div className="span-8 tiles" {...(platform === "mobile" ? { tabIndex: 0, role: "region", "aria-label": "Key numbers" } : {})}>
          <MetricTile label="Weight" icon={Scale} value={<span className="metric">{profile.weightKg.toFixed(1)}</span>} unit="kg"
            delta={change != null ? { text: `${change > 0 ? "+" : ""}${change} kg in ${range}`, tone: "neutral", icon: change > 0 ? TrendingUp : TrendingDown } : undefined}
            hint={change == null ? "Log twice to see a trend" : undefined} />
          <MetricTile label="Body fat (estimate)" icon={Target} value={<span className="metric">{bodyFatOf(profile).toFixed(1)}</span>} unit="%"
            hint={profile.bodyFatMethod ?? "Waist-based estimate"} />
          <MetricTile label="Daily target" icon={Flame} value={<span className="metric">{targets.kcal.toLocaleString()}</span>} unit="kcal"
            hint={`${GOAL_LABEL[profile.goal]} · burn ≈ ${targets.tdee.toLocaleString()}`} />
          <MetricTile label="Protein target" icon={Utensils} value={<span className="metric">{targets.proteinG}</span>} unit="g"
            hint={`${targets.proteinPerKg} g per kg · BMI ${bmi(profile.weightKg, profile.heightCm).toFixed(1)}`} />
        </div>

        <Card className="span-8" title="Weight trend" action={<span className="small muted">{range === "1y" ? "Last year" : `Last ${RANGE_DAYS[range]} days`}</span>}>
          {series.length >= 2 ? (
            <LineChart label="Weight over time in kilograms" height={platform === "mobile" ? 180 : 240}
              series={[{ label: "Weight", color: "var(--brand)", points: series, area: true }]}
              yFormat={(v) => v.toFixed(1)} xFormat={fmtDay} />
          ) : (
            <EmptyState art={<EmptyArt kind="weights" />} title={series.length ? "One more weigh-in to draw a trend" : "No weigh-ins yet"}
              action={<Button icon={Plus} onClick={() => setQuery({ log: "weight" })}>Log weight</Button>}>
              Weigh yourself once or twice a week at the same time of day.
            </EmptyState>
          )}
        </Card>

        <Card className="span-4 tip-card" title="Coach tip" action={<Ic icon={Lightbulb} size={18} className="t-energy" />}>
          <div className="stack" style={{ "--gap": "var(--s-3)" } as React.CSSProperties}>
            <h3 className="tip-title">{tip.title}</h3>
            <p className="muted">{tip.body}</p>
            {tip.action && <Button to={tip.action.to} icon={ChevronRight}>{tip.action.label}</Button>}
          </div>
        </Card>

        <Card className="span-7" title="Today's meals" pad={false} action={<Button size="sm" to="/diet">Week plan</Button>}>
          {t.loading ? (
            <div className="stack pad">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={48} />)}</div>
          ) : t.todayMeals.length === 0 ? (
            <EmptyState title="Meals are unavailable">The food list could not be loaded. Check your connection and reload.</EmptyState>
          ) : (
            t.todayMeals.map((m) => {
              const done = t.eatenIds.has(m.id);
              return (
                <ListRow key={m.id} done={done} onClick={() => { toggleMeal(m.id); if (!done) toast(`${m.name} marked as eaten.`); }}
                  leading={<span className={`check${done ? " is-on" : ""}`} role="checkbox" aria-checked={done} aria-label={`${m.name} eaten`}>{done && <Ic icon={Check} size={16} />}</span>}
                  title={`${m.name} · ${m.items.map((i) => prettyFood(i.food.food_name)).join(" + ")}`}
                  subtitle={`${m.time} · ${m.kcal} kcal · ${Math.round(m.protein)} g protein`} />
              );
            })
          )}
        </Card>

        <Card className="span-5" title="Today's workout">
          {t.workout ? (
            <div className="stack">
              <div className="row-between">
                <div>
                  <div className="tip-title">{t.workout.name}</div>
                  <div className="small muted">{t.workout.focus} · {t.workout.exercises.length} exercises · about {Math.round(t.workout.exercises.reduce((s, e) => s + e.sets * (45 + e.restSec), 0) / 60)} min</div>
                </div>
                {t.trainedToday && <Badge tone="good">Done</Badge>}
              </div>
              <ul className="mini-list">
                {t.workout.exercises.slice(0, 4).map((e) => <li key={e.exercise_id}><span>{e.exercise_name}</span><span className="num small muted">{e.sets} × {e.reps}</span></li>)}
              </ul>
              <Button variant={t.trainedToday ? "secondary" : "primary"} icon={Dumbbell} block={platform === "mobile"} to={`/train/workout/${t.workout.index}`}>
                {t.trainedToday ? "Train again" : "Start workout"}
              </Button>
            </div>
          ) : (
            <EmptyState art={<EmptyArt kind="workouts" />} title="Rest day">Walking, stretching and a good night's sleep all count towards recovery.</EmptyState>
          )}
        </Card>

        <div className="span-12"><Disclaimer /></div>
      </div>
      <LogWeight key={String(q.get("log"))} open={q.get("log") === "weight"} onClose={() => setQuery({ log: null })} current={profile.weightKg} />
    </Page>
  );
}

function LogWeight({ open, onClose, current }: { open: boolean; onClose: () => void; current: number }) {
  const [kg, setKg] = useState(current);
  return (
    <Sheet open={open} onClose={onClose} title="Log weight" snaps={[0.5, 0.9]}
      footer={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={() => { logWeight(kg); update("profile", { setupDone: true }); onClose(); toast(`Weight saved: ${kg.toFixed(1)} kg.`); }}>Save weight</Button>
      </>}>
      <div className="stack">
        <NumberField label="Weight today" unit="kg" value={kg} onChange={setKg} min={30} max={300} step={0.1} decimals={1} />
        <p className="small muted">Weigh in the morning, after the bathroom and before eating, for the most comparable numbers.</p>
      </div>
    </Sheet>
  );
}

