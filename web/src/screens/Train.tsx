import { ChevronRight, Dumbbell, History, Play, Search } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { setQuery, useQuery } from "../app/router";
import { usePlatform } from "../app/platform";
import { SCHEME, type PlannedExercise } from "../domain/training";
import { dayNum, todayNum } from "../domain/analytics";
import { usePlan } from "../domain/usePlan";
import { weekday, WEEKDAYS } from "../domain/meals";
import type { Exercise } from "../lib/data";
import { useStore } from "../store/store";
import { Badge, Button, Card, Chip, Disclaimer, EmptyState, Ic, ListRow, Skeleton, Tabs, TextInput } from "../ui/core";
import { EmptyArt, MuscleMap, parseMuscles } from "../ui/art";
import { Page } from "../ui/Page";
import { Sheet } from "../ui/Sheet";

type View = "program" | "library" | "history";
const muscleText = (e: Exercise) => [...new Set(parseMuscles(e.primary_muscles))].join(", ");

export default function Train() {
  const q = useQuery();
  const view = (q.get("view") as View) ?? "program";
  return (
    <Page title="Train" subtitle="Your program, the exercise library and past sessions.">
      <div className="stack" style={{ "--gap": "var(--s-5)" } as React.CSSProperties}>
        <Tabs<View> label="Training views" value={view} onChange={(v) => setQuery({ view: v === "program" ? null : v })}
          options={[{ value: "program", label: "Program" }, { value: "library", label: "Exercises" }, { value: "history", label: "History" }]} />
        {view === "program" && <Program />}
        {view === "library" && <Library />}
        {view === "history" && <HistoryView />}
        <Disclaimer>Learn each movement with light weight first. Stop if anything hurts beyond normal effort, and ask a professional if you have an injury.</Disclaimer>
      </div>
    </Page>
  );
}

function Program() {
  const plan = usePlan();
  const platform = usePlatform();
  const sessions = useStore("sessions");
  const wd = weekday();
  const initial = plan.training.find((d) => d.weekday >= wd)?.index ?? 0;
  const [sel, setSel] = useState<number | null>(null);
  const [ex, setEx] = useState<Exercise | null>(null);
  const day = plan.training[sel ?? initial];
  const scheme = SCHEME[plan.profile.goal];

  if (plan.loading) return <Skeleton h={360} />;
  if (!day) return <EmptyState art={<EmptyArt kind="workouts" />} title="No program yet">The exercise library could not be loaded. Check your connection and reload.</EmptyState>;

  const muscles = day.exercises.map((e) => e.primary_muscles).join(",");
  const secondary = day.exercises.map((e) => e.secondary_muscles).join(",");
  const minutes = Math.round(day.exercises.reduce((s, e) => s + e.sets * (45 + e.restSec), 0) / 60);

  return (
    <div className="grid">
      <Card className="span-4" title="This week" pad={false}>
        {plan.training.map((d) => {
          const done = sessions.some((s) => s.day === d.name && todayNum() - dayNum(s.date) < 7);
          return (
            <ListRow key={d.index} done={done} title={d.name} subtitle={`${WEEKDAYS[d.weekday]}${d.weekday === wd ? " (today)" : ""} · ${d.focus}`}
              leading={<span className={`day-badge${d.index === day.index ? " is-on" : ""}`}>{WEEKDAYS[d.weekday].slice(0, 2)}</span>}
              trailing={done ? <Badge tone="good">Done</Badge> : <Ic icon={ChevronRight} size={18} />} onClick={() => setSel(d.index)} />
          );
        })}
        <p className="small muted pad">{scheme.sets} working sets of {scheme.reps} reps, {scheme.restSec} s rest. Cardio: {scheme.cardio}.</p>
      </Card>
      <Card className="span-8" title={day.name} action={<Button variant="primary" icon={Play} to={`/train/workout/${day.index}`}>{platform === "mobile" ? "Start" : "Start workout"}</Button>}>
        <div className="train-detail">
          <div className="stack">
            <p className="small muted">{day.focus} · about {minutes} min</p>
            <ol className="ex-list">
              {day.exercises.map((e: PlannedExercise, i) => (
                <li key={e.exercise_id}>
                  <button type="button" className="ex-row" onClick={() => setEx(e)}>
                    <span className="ex-n num">{i + 1}</span>
                    <span className="row-main"><span className="row-title">{e.exercise_name}</span><span className="row-sub">{muscleText(e) || e.category} · {e.equipment || "No equipment"}</span></span>
                    <span className="num strong">{e.sets} × {e.reps}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <figure className="train-map">
            <MuscleMap primary={muscles} secondary={secondary} />
            <figcaption className="small muted">Muscles worked: darker is the main target.</figcaption>
          </figure>
        </div>
      </Card>
      <ExerciseSheet ex={ex} onClose={() => setEx(null)} />
    </div>
  );
}

const CATS = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Calves", "Abs", "Cardio"];

function Library() {
  const plan = usePlan();
  const [cat, setCat] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [ex, setEx] = useState<Exercise | null>(null);
  const needle = useDeferredValue(text).trim().toLowerCase();
  const list = useMemo(
    () => plan.exercises
      .filter((e) => !cat || e.category === cat)
      .filter((e) => !needle || e.exercise_name.toLowerCase().includes(needle) || e.primary_muscles.toLowerCase().includes(needle))
      .sort((a, b) => Number(!!b.primary_muscles) - Number(!!a.primary_muscles) || a.exercise_name.localeCompare(b.exercise_name))
      .slice(0, 120),
    [plan.exercises, cat, needle],
  );
  if (plan.loading) return <Skeleton h={320} />;
  return (
    <div className="stack">
      <div className="search-field"><Ic icon={Search} size={18} /><TextInput type="search" placeholder="Search exercises or muscles" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search exercises" /></div>
      <div className="chips" role="group" aria-label="Body part">
        <Chip active={!cat} onClick={() => setCat(null)}>All</Chip>
        {CATS.map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(cat === c ? null : c)}>{c}</Chip>)}
      </div>
      {list.length === 0 ? <EmptyState art={<EmptyArt kind="search" />} title="No exercises match">Try another word or body part.</EmptyState> : (
        <Card pad={false} className="ex-grid">
          {list.map((e) => <ListRow key={e.exercise_id} icon={Dumbbell} title={e.exercise_name} subtitle={`${e.category} · ${muscleText(e) || "muscles not listed"}`} onClick={() => setEx(e)} trailing={<Ic icon={ChevronRight} size={18} />} />)}
        </Card>
      )}
      <p className="small muted">Exercise data from wger (CC BY-SA). {plan.exercises.length} exercises.</p>
      <ExerciseSheet ex={ex} onClose={() => setEx(null)} />
    </div>
  );
}

function ExerciseSheet({ ex, onClose }: { ex: Exercise | null; onClose: () => void }) {
  return (
    <Sheet open={!!ex} onClose={onClose} title={ex?.exercise_name ?? ""} webAs="panel">
      {ex && (
        <div className="stack">
          <div className="row wrap"><Badge icon={false}>{ex.category}</Badge><Badge icon={false}>{ex.equipment || "No equipment"}</Badge>{ex.is_bodyweight && <Badge tone="info" icon={false}>Bodyweight</Badge>}</div>
          {ex.primary_muscles ? (
            <>
              <MuscleMap primary={ex.primary_muscles} secondary={ex.secondary_muscles} />
              <dl className="kv">
                <dt>Main muscles</dt><dd>{muscleText(ex)}</dd>
                {ex.secondary_muscles && <><dt>Also works</dt><dd>{[...new Set(parseMuscles(ex.secondary_muscles))].join(", ")}</dd></>}
              </dl>
            </>
          ) : <p className="muted">The muscles for this exercise are not listed in the source data.</p>}
          <p className="small muted">Move with control, keep 1–3 reps in reserve on most sets, and add load only when every rep looks the same.</p>
        </div>
      )}
    </Sheet>
  );
}

function HistoryView() {
  const sessions = useStore("sessions");
  if (!sessions.length) return <EmptyState art={<EmptyArt kind="workouts" />} title="No workouts yet" action={<Button variant="primary" icon={Play} to="/train/workout/0">Start your first workout</Button>}>Finished workouts appear here with their sets and time.</EmptyState>;
  return (
    <Card pad={false}>
      {[...sessions].reverse().map((s) => (
        <ListRow key={s.id} icon={History} title={s.day} subtitle={`${new Date(`${s.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} · ${Math.round(s.durationSec / 60)} min · ${s.sets.length} sets`}
          trailing={<span className="num small">{Math.round(s.sets.reduce((v, x) => v + x.reps * (x.kg ?? 0), 0)).toLocaleString()} kg</span>} />
      ))}
    </Card>
  );
}
