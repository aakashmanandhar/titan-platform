import { Calendar, Check, ChevronRight, Dumbbell, Info, Salad, ScanLine } from "lucide-react";
import { useMemo } from "react";
import { usePlatform } from "../app/platform";
import { project, type Goal } from "../domain/energyBalance";
import { GOAL_HINT, GOAL_LABEL, PACE, person, targetsFor } from "../domain/targets";
import { SCHEME } from "../domain/training";
import { update, useStore, type Diet, type Pace } from "../store/store";
import { Badge, Button, Card, Disclaimer, Ic, ListRow, Segmented } from "../ui/core";
import { Page } from "../ui/Page";
import { toast } from "../ui/Toast";

const PHASES = [
  { weeks: [1, 4], name: "Foundation", body: "Learn the lifts, hit your protein most days, weigh in twice a week." },
  { weeks: [5, 8], name: "Build", body: "Add a little weight or a rep each week while technique stays clean." },
  { weeks: [9, 12], name: "Progress", body: "Keep the trend going. If weight stalls for two weeks, adjust calories slightly." },
  { weeks: [13, 16], name: "Consolidate", body: "Lighter first week, then test your best sets and review the numbers." },
] as const;

const daysBetween = (a: string, b: Date) => Math.floor((b.getTime() - new Date(`${a}T00:00:00`).getTime()) / 86_400_000);

export default function Programs() {
  const profile = useStore("profile");
  const platform = usePlatform();
  const t = targetsFor(profile);
  const week = Math.min(16, Math.max(1, Math.floor(daysBetween(profile.programStart, new Date()) / 7) + 1));
  const scheme = SCHEME[profile.goal];
  const weeks = useMemo(() => {
    try { return t.blocked ? [] : project(person(profile), t.kcal, 16, true, t.proteinPerKg); } catch { return []; }
  }, [profile, t.kcal, t.blocked, t.proteinPerKg]);
  const at = (w: number) => weeks[Math.min(w, weeks.length - 1)];

  const choose = (patch: Parameters<typeof update<"profile">>[1]) => update("profile", patch);

  return (
    <Page title="Programs" subtitle={`Week ${week} of 16 · ${GOAL_LABEL[profile.goal]}`}>
      <div className="grid">
        <div className="span-5 stack">
          <Card title="Goal">
            <div className="choice-list" role="radiogroup" aria-label="Goal">
              {(Object.keys(GOAL_LABEL) as Goal[]).map((g) => {
                const blocked = targetsFor(profile, g).blocked;
                return (
                  <button key={g} type="button" role="radio" aria-checked={profile.goal === g} disabled={!!blocked} className={`choice${profile.goal === g ? " is-on" : ""}`} onClick={() => choose({ goal: g })}>
                    <span className="choice-main"><span className="choice-title">{GOAL_LABEL[g]}</span><span className="small muted">{blocked ? "Not available at your current BMI" : GOAL_HINT[g]}</span></span>
                    <span className="choice-dot" aria-hidden="true">{profile.goal === g && <Check size={14} strokeWidth={2.5} />}</span>
                  </button>
                );
              })}
            </div>
          </Card>
          {(profile.goal === "fat_loss" || profile.goal === "muscle_gain") && (
            <Card title="Pace">
              <div className="stack">
                <Segmented<Pace> label="Pace" block value={profile.pace} onChange={(pace) => choose({ pace })}
                  options={(Object.keys(PACE) as Pace[]).map((p) => ({ value: p, label: PACE[p].label }))} />
                <p className="small muted">{PACE[profile.pace].note}. {profile.goal === "fat_loss" ? `About ${Math.abs(t.weeklyChangeKg).toFixed(2)} kg a week, never more than 1% of your weight.` : `About ${t.weeklyChangeKg.toFixed(2)} kg a week; faster gain is mostly fat.`}</p>
                {t.floored && <div className="callout callout-caution" role="note"><Info size={18} aria-hidden="true" /><p>This pace would take you below the safe minimum, so calories are held at {t.kcal.toLocaleString()} kcal. A gentler pace is the better choice.</p></div>}
              </div>
            </Card>
          )}
          <Card title="How you train and eat">
            <div className="stack">
              <Segmented label="Training days a week" block value={String(profile.trainingDays) as "3" | "4"} onChange={(v) => choose({ trainingDays: Number(v) as 3 | 4 })}
                options={[{ value: "3", label: "3 days, full body" }, { value: "4", label: "4 days, upper/lower" }]} />
              <Segmented label="Equipment" block value={profile.equipment} onChange={(equipment) => choose({ equipment })}
                options={[{ value: "gym", label: "Gym" }, { value: "home", label: "Home, minimal kit" }]} />
              <Segmented<Diet> label="Food preference" block value={profile.diet} onChange={(diet) => choose({ diet })}
                options={[{ value: "any", label: "Everything" }, { value: "vegetarian", label: "Vegetarian" }, { value: "vegan", label: "Vegan" }]} />
            </div>
          </Card>
        </div>

        <div className="span-7 stack">
          <Card title="Your plan in numbers">
            <div className="plan-figures">
              <div><span className="label">Calories</span><span className="metric t-energy">{t.kcal.toLocaleString()}</span><span className="small muted">kcal a day</span></div>
              <div><span className="label">Protein</span><span className="metric t-protein">{t.proteinG} g</span><span className="small muted">{t.proteinPerKg} g per kg</span></div>
              <div><span className="label">Training</span><span className="metric">{profile.trainingDays}×</span><span className="small muted">{scheme.sets} sets of {scheme.reps}</span></div>
              <div><span className="label">Cardio</span><span className="strong">{scheme.cardio}</span><span className="small muted">on top of training</span></div>
            </div>
          </Card>

          <Card title="16-week timeline" action={<Badge tone="info" icon={false}>Week {week}</Badge>}>
            <ol className="timeline">
              {PHASES.map((ph) => {
                const [a, b] = ph.weeks;
                const state = week > b ? "done" : week >= a ? "now" : "next";
                const end = at(b);
                return (
                  <li key={ph.name} className={`tl-item is-${state}`} aria-current={state === "now" ? "step" : undefined}>
                    <span className="tl-dot" aria-hidden="true">{state === "done" && <Ic icon={Check} size={14} />}</span>
                    <div className="tl-body">
                      <div className="row-between"><span className="tl-title">{ph.name}</span><span className="small muted num">Weeks {a}–{b}</span></div>
                      <p className="small muted">{ph.body}</p>
                      {state === "now" && <div className="tl-progress" style={{ "--p": `${((week - a + 1) / 4) * 100}%` } as React.CSSProperties} role="progressbar" aria-valuenow={week - a + 1} aria-valuemin={0} aria-valuemax={4} aria-label={`${ph.name} progress`} />}
                      {end && <p className="small">Projected by week {b}: <span className="num strong">{end.weightKg.toFixed(1)} kg</span>, <span className="num strong">{end.bodyFatPct.toFixed(1)}%</span> body fat</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>

          <Card pad={false}>
            <ListRow icon={ScanLine} title="Body projection" subtitle="See the plan week by week as a silhouette and chart" to="/projection" trailing={<Ic icon={ChevronRight} size={18} />} />
            <ListRow icon={Salad} title="This week's meals" subtitle={`${t.kcal.toLocaleString()} kcal and ${t.proteinG} g protein a day`} to="/diet" trailing={<Ic icon={ChevronRight} size={18} />} />
            <ListRow icon={Dumbbell} title="Training program" subtitle={`${profile.trainingDays} days a week · ${profile.equipment === "gym" ? "gym" : "home"}`} to="/train" trailing={<Ic icon={ChevronRight} size={18} />} />
            <ListRow icon={Calendar} title="Restart the 16 weeks" subtitle={`Started ${new Date(`${profile.programStart}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" })}`} onClick={() => { update("profile", { programStart: new Date().toISOString().slice(0, 10) }); toast("Your 16 weeks start again today."); }} />
          </Card>
          {platform !== "mobile" && <Disclaimer />}
        </div>
        {platform === "mobile" && <Disclaimer />}
      </div>
      {!profile.setupDone && <div className="span-12" style={{ marginTop: "var(--s-5)" }}><Button variant="primary" to="/calculator">Set up your numbers first</Button></div>}
    </Page>
  );
}
