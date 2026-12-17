import { Check, ChevronLeft, ChevronRight, Minus, Pause, Play, Plus, SkipForward, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { goBack, navigate } from "../app/router";
import { haptic, usePlatform } from "../app/platform";
import { usePlan } from "../domain/usePlan";
import { get, set, today, type SetLog } from "../store/store";
import { Button, EmptyState, Ic, Skeleton } from "../ui/core";
import { MuscleMap } from "../ui/art";
import { Page } from "../ui/Page";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/Toast";

// Full-screen workout: one exercise at a time, a set tracker, and a rest timer that starts when a set is done.
// The screen stays awake where supported. Nothing is saved until you finish.

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

export default function Workout({ params }: { params: Record<string, string> }) {
  const plan = usePlan();
  const platform = usePlatform();
  const day = plan.training[Number(params.day)] ?? plan.training[0];
  const [i, setI] = useState(0);
  const [logs, setLogs] = useState<Record<number, { reps: number; kg: number; done: boolean }[]>>({});
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [paused, setPaused] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const started = useRef(Date.now());

  // keep the screen awake during the workout
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    return () => void lock?.release().catch(() => undefined);
  }, []);

  // rest timer tick
  useEffect(() => {
    if (!rest || paused) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [rest, paused]);
  const left = rest ? Math.ceil((rest.until - now) / 1000) : 0;
  useEffect(() => {
    if (rest && left <= 0) { setRest(null); haptic(200); toast("Rest over: next set."); }
  }, [rest, left]);

  if (plan.loading) return <div className="workout"><Skeleton h={400} /></div>;
  if (!day || !day.exercises.length) return <Page title="Workout"><EmptyState title="No workout found">Go back to Train and pick a day.</EmptyState></Page>;

  const ex = day.exercises[i];
  const sets = logs[ex.exercise_id] ?? Array.from({ length: ex.sets }, () => ({ reps: Number(ex.reps.split("-")[1] ?? ex.reps) || 10, kg: 0, done: false }));
  const upd = (k: number, patch: Partial<(typeof sets)[number]>) => setLogs((l) => ({ ...l, [ex.exercise_id]: sets.map((s, j) => (j === k ? { ...s, ...patch } : s)) }));
  const doneCount = Object.values(logs).flat().filter((s) => s.done).length;
  const totalSets = day.exercises.reduce((s, e) => s + e.sets, 0);

  const complete = (k: number) => {
    const wasDone = sets[k].done;
    upd(k, { done: !wasDone });
    if (!wasDone) {
      haptic(20);
      const lastOfExercise = sets.filter((s, j) => j !== k && !s.done).length === 0;
      if (!lastOfExercise) setRest({ until: Date.now() + ex.restSec * 1000, total: ex.restSec });
      else if (i < day.exercises.length - 1) { setRest({ until: Date.now() + ex.restSec * 1000, total: ex.restSec }); setI(i + 1); }
      setNow(Date.now());
    }
  };

  const finish = () => {
    const out: SetLog[] = [];
    for (const e of day.exercises) for (const s of logs[e.exercise_id] ?? []) if (s.done) out.push({ exerciseId: e.exercise_id, name: e.exercise_name, reps: s.reps, kg: s.kg || null });
    if (!out.length) { toast("Mark at least one set as done to save the workout.", "info"); return; }
    set("sessions", [...get("sessions"), { id: crypto.randomUUID(), date: today(), day: day.name, durationSec: Math.round((Date.now() - started.current) / 1000), sets: out }]);
    haptic(40);
    toast(`Workout saved: ${out.length} sets.`);
    navigate("/train?view=history", { replace: true });
  };

  const exit = () => (doneCount ? setConfirmExit(true) : goBack("/train"));
  const pct = rest ? Math.max(0, left) / rest.total : 0;

  return (
    <div className={`workout${platform === "mobile" ? " is-mobile" : ""}`}>
      <header className="wo-head chrome">
        <button type="button" className="m-icon-btn" onClick={exit} aria-label="Close workout"><Ic icon={X} size={22} /></button>
        <div className="wo-title"><span className="strong">{day.name}</span><span className="small muted num">{doneCount} of {totalSets} sets</span></div>
        <Button variant="primary" size="sm" onClick={finish}>Finish</Button>
      </header>
      <div className="wo-progress" aria-hidden="true"><span style={{ transform: `scaleX(${doneCount / totalSets})` }} /></div>

      <main className="wo-body" id="main">
        <div className="wo-ex">
          <span className="label">Exercise {i + 1} of {day.exercises.length}</span>
          <h1 className="display wo-name">{ex.exercise_name}</h1>
          <p className="muted">{ex.sets} sets of {ex.reps} · rest {ex.restSec} s · {ex.equipment || "no equipment"}</p>
        </div>

        <div className="wo-grid">
          <ol className="wo-sets" aria-label="Sets">
            {sets.map((s, k) => (
              <li key={k} className={`wo-set${s.done ? " is-done" : ""}`}>
                <span className="wo-set-n num">{k + 1}</span>
                <Stepper label={`Set ${k + 1} weight`} unit="kg" value={s.kg} step={2.5} onChange={(kg) => upd(k, { kg })} />
                <Stepper label={`Set ${k + 1} reps`} unit="reps" value={s.reps} step={1} onChange={(reps) => upd(k, { reps })} />
                <button type="button" className={`wo-done${s.done ? " is-on" : ""}`} aria-pressed={s.done} aria-label={`Set ${k + 1} ${s.done ? "done" : "not done"}`} onClick={() => complete(k)}>
                  <Ic icon={Check} size={22} />
                </button>
              </li>
            ))}
          </ol>
          {platform !== "mobile" && <figure className="train-map"><MuscleMap primary={ex.primary_muscles} secondary={ex.secondary_muscles} /></figure>}
        </div>
      </main>

      <footer className="wo-foot chrome">
        <Button icon={ChevronLeft} disabled={i === 0} onClick={() => setI(i - 1)} aria-label="Previous exercise" />
        <div className="wo-dots" aria-hidden="true">{day.exercises.map((e, j) => <span key={e.exercise_id} className={j === i ? "is-on" : (logs[e.exercise_id] ?? []).some((x) => x.done) ? "is-done" : ""} />)}</div>
        <Button icon={ChevronRight} disabled={i === day.exercises.length - 1} onClick={() => setI(i + 1)} aria-label="Next exercise" />
      </footer>

      {rest && (
        <div className="wo-rest" role="timer" aria-live="off" aria-label={`Rest ${fmt(left)} left`}>
          <svg viewBox="0 0 120 120" className="wo-rest-ring" aria-hidden="true">
            <circle cx="60" cy="60" r="52" className="wo-rest-track" />
            <circle cx="60" cy="60" r="52" className="wo-rest-bar" pathLength={1} style={{ strokeDashoffset: 1 - pct }} />
          </svg>
          <div className="wo-rest-main">
            <span className="label">Rest</span>
            <span className="metric-xl num">{fmt(left)}</span>
            <span className="small muted">Next: {day.exercises[i].exercise_name}</span>
          </div>
          <div className="wo-rest-actions">
            <Button size="sm" icon={Minus} aria-label="15 seconds less" onClick={() => setRest({ ...rest, until: rest.until - 15000 })} />
            <Button size="sm" icon={paused ? Play : Pause} aria-label={paused ? "Resume" : "Pause"} onClick={() => {
              if (paused) setRest({ ...rest, until: Date.now() + left * 1000 });
              setPaused(!paused);
            }} />
            <Button size="sm" icon={Plus} aria-label="15 seconds more" onClick={() => setRest({ until: rest.until + 15000, total: rest.total + 15 })} />
            <Button size="sm" variant="primary" icon={SkipForward} onClick={() => setRest(null)}>Skip</Button>
          </div>
        </div>
      )}

      <Sheet open={confirmExit} onClose={() => setConfirmExit(false)} title="Leave this workout?"
        footer={<>
          <Button onClick={() => { setConfirmExit(false); goBack("/train"); }}>Discard</Button>
          <Button variant="primary" onClick={finish}>Save and finish</Button>
        </>}>
        <p>You have {doneCount} completed {doneCount === 1 ? "set" : "sets"}. Save them, or discard this workout.</p>
      </Sheet>
    </div>
  );
}

function Stepper({ label, unit, value, step, onChange }: { label: string; unit: string; value: number; step: number; onChange: (v: number) => void }) {
  return (
    <div className="wo-step" role="group" aria-label={label}>
      <button type="button" aria-label={`Less ${unit}`} onClick={() => onChange(Math.max(0, +(value - step).toFixed(1)))}><Minus size={16} /></button>
      <label className="wo-step-val">
        <input inputMode="decimal" value={value} aria-label={label} onChange={(e) => { const v = Number(e.target.value.replace(",", ".")); if (!Number.isNaN(v)) onChange(v); }} onFocus={(e) => e.target.select()} />
        <span className="small muted">{unit}</span>
      </label>
      <button type="button" aria-label={`More ${unit}`} onClick={() => onChange(+(value + step).toFixed(1))}><Plus size={16} /></button>
    </div>
  );
}
