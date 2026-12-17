import { Check, Search } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { setQuery, useQuery } from "../app/router";
import { usePlatform } from "../app/platform";
import { allowed, dayTotals, prettyFood, weekday, WEEKDAYS, type FoodItem, type Meal } from "../domain/meals";
import { usePlan } from "../domain/usePlan";
import { toggleMeal, today, useStore } from "../store/store";
import { MacroBar } from "../ui/Chart";
import { Card, Chip, Disclaimer, EmptyState, Ic, Skeleton, Tabs, TextInput } from "../ui/core";
import { EmptyArt, FOOD_GROUP_LABEL, FoodGlyph } from "../ui/art";
import { Page } from "../ui/Page";

type View = "plan" | "foods";

export default function Diet() {
  const q = useQuery();
  const view = (q.get("view") as View) ?? "plan";
  return (
    <Page title="Diet" subtitle="A week of meals built from your targets, and the foods behind them.">
      <div className="stack" style={{ "--gap": "var(--s-5)" } as React.CSSProperties}>
        <Tabs<View> label="Diet views" value={view} onChange={(v) => setQuery({ view: v === "plan" ? null : v })}
          options={[{ value: "plan", label: "Meal plan" }, { value: "foods", label: "Food library" }]} />
        {view === "plan" ? <MealPlan /> : <FoodLibrary />}
        <Disclaimer />
      </div>
    </Page>
  );
}

function MealPlan() {
  const plan = usePlan();
  const platform = usePlatform();
  const meals = useStore("meals");
  const todayWd = weekday();
  const [day, setDay] = useState(todayWd);
  const dayMeals = plan.week[day] ?? [];
  const totals = dayTotals(dayMeals);
  const eatenIds = new Set(day === todayWd ? meals[today()] ?? [] : []);

  if (plan.loading) return <div className="stack">{[0, 1, 2].map((i) => <Skeleton key={i} h={88} />)}</div>;
  if (plan.error) return <EmptyState art={<EmptyArt kind="offline" />} title="Meals are unavailable">The food list could not be loaded. Check your connection and reload.</EmptyState>;

  const strip = (
    <div className="week-strip" role="tablist" aria-label="Day of the week">
      {WEEKDAYS.map((d, i) => {
        const tot = dayTotals(plan.week[i] ?? []);
        return (
          <button key={d} type="button" role="tab" aria-selected={day === i} className={`week-day${day === i ? " is-on" : ""}${i === todayWd ? " is-today" : ""}`} onClick={() => setDay(i)}>
            <span className="week-day-name">{d}</span>
            <span className="num small">{Math.round(tot.kcal)}</span>
            {i === todayWd && <span className="sr-only">(today)</span>}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="grid">
      <div className={platform === "mobile" ? "" : "span-12"}>{strip}</div>
      <Card className="span-4 self-start" title={day === todayWd ? "Today" : WEEKDAYS[day]}>
        <div className="stack">
          <div className="row-between"><span className="muted small">Calories</span><span className="num strong">{Math.round(totals.kcal)} / {plan.targets.kcal} kcal</span></div>
          <div className="row-between"><span className="muted small">Protein</span><span className="num strong">{Math.round(totals.protein)} / {plan.targets.proteinG} g</span></div>
          <MacroBar protein={totals.protein} carbs={totals.carbs} fat={totals.fat} />
          <p className="small muted">Portions are rounded to 5 g. Swap any food for one from the same group in the food library.</p>
        </div>
      </Card>
      <div className="span-8 stack">
        {dayMeals.map((m) => <MealCard key={m.id} meal={m} eaten={eatenIds.has(m.id)} canTick={day === todayWd} />)}
      </div>
    </div>
  );
}

function MealCard({ meal, eaten, canTick }: { meal: Meal; eaten: boolean; canTick: boolean }) {
  return (
    <Card className={`meal${eaten ? " is-eaten" : ""}`}>
      <div className="meal-head">
        <div>
          <div className="row" style={{ "--gap": "var(--s-2)" } as React.CSSProperties}><span className="tip-title">{meal.name}</span><span className="small muted num">{meal.time}</span></div>
          <div className="small muted num">{meal.kcal} kcal · {Math.round(meal.protein)} g protein</div>
        </div>
        {canTick && (
          <button type="button" className={`check-btn${eaten ? " is-on" : ""}`} aria-pressed={eaten} onClick={() => toggleMeal(meal.id)}>
            <span className={`check${eaten ? " is-on" : ""}`} aria-hidden="true">{eaten && <Ic icon={Check} size={16} />}</span>{eaten ? "Eaten" : "Mark eaten"}
          </button>
        )}
      </div>
      <ul className="meal-items">
        {meal.items.map((p) => (
          <li key={p.food.fdc_id}>
            <FoodGlyph group={p.food.food_group} size={36} />
            <div className="row-main"><span className="row-title">{prettyFood(p.food.food_name)}</span><span className="row-sub num">{p.kcal} kcal · P {Math.round(p.protein)} · C {Math.round(p.carbs)} · F {Math.round(p.fat)}</span></div>
            <span className="metric meal-grams">{p.grams}<span className="unit">g</span></span>
          </li>
        ))}
      </ul>
      <MacroBar compact protein={meal.protein} carbs={meal.carbs} fat={meal.fat} />
    </Card>
  );
}

const GROUPS = ["poultry", "meat", "fish_seafood", "egg", "dairy", "legume_soy", "nut_seed", "grain"] as const;

function FoodLibrary() {
  const plan = usePlan();
  const [group, setGroup] = useState<string | null>(null);
  const [text, setText] = useState("");
  const deferred = useDeferredValue(text);
  const diet = plan.profile.diet;
  const list = useMemo(() => {
    const needle = deferred.trim().toLowerCase();
    return plan.foods
      .filter((f: FoodItem) => allowed(f, diet))
      .filter((f) => !group || f.food_group === group)
      .filter((f) => !needle || f.food_name.toLowerCase().includes(needle))
      .sort((a, b) => b.protein_g_per_100kcal - a.protein_g_per_100kcal)
      .slice(0, 80);
  }, [plan.foods, diet, group, deferred]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const f of plan.foods) if (allowed(f, diet)) c[f.food_group] = (c[f.food_group] ?? 0) + 1;
    return c;
  }, [plan.foods, diet]);

  if (plan.loading) return <Skeleton h={320} />;
  return (
    <div className="stack">
      <div className="search-field">
        <Ic icon={Search} size={18} />
        <TextInput type="search" placeholder="Search foods, for example lentils or salmon" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search foods" />
      </div>
      <div className="chips" role="group" aria-label="Food group">
        <Chip active={!group} onClick={() => setGroup(null)}>All</Chip>
        {GROUPS.filter((g) => counts[g]).map((g) => <Chip key={g} active={group === g} count={counts[g]} onClick={() => setGroup(group === g ? null : g)}>{FOOD_GROUP_LABEL[g]}</Chip>)}
      </div>
      <p className="small muted">Sorted by protein per 100 kcal: the higher it is, the easier it makes your protein target. {diet !== "any" && `Showing ${diet} foods only.`}</p>
      {list.length === 0 ? (
        <EmptyState art={<EmptyArt kind="search" />} title="No foods match">Try a shorter word or another group.</EmptyState>
      ) : (
        <Card pad={false} className="food-list">
          {list.map((f) => (
            <div key={f.fdc_id} className="food-row">
              <FoodGlyph group={f.food_group} size={36} />
              <div className="row-main"><span className="row-title">{prettyFood(f.food_name)}</span><span className="row-sub">{FOOD_GROUP_LABEL[f.food_group as keyof typeof FOOD_GROUP_LABEL] ?? "Other"} · {Math.round(f.energy_kcal_100g)} kcal per 100 g</span></div>
              <div className="food-stat"><span className="metric t-protein">{f.protein_g_100g.toFixed(0)}<span className="unit">g</span></span><span className="small muted">per 100 g</span></div>
              <div className="food-stat hide-mobile"><span className="metric">{f.protein_g_per_100kcal.toFixed(1)}</span><span className="small muted">g / 100 kcal</span></div>
            </div>
          ))}
        </Card>
      )}
      <p className="small muted">Source: USDA FoodData Central (public domain).</p>
    </div>
  );
}
