import type { Exercise } from "../lib/data";
import type { Profile, Session, SetLog, WeightEntry } from "../store/store";
import { DAY, dayNum, isoOf } from "./analytics";
import { buildTraining, SCHEDULE } from "./training";

// Ten weeks of believable history for exploring Titan without your own data: a steady fat-loss phase with
// normal day-to-day weight noise, most meals logged, most workouts done, and loads that creep up each week.
// Seeded, so everyone sees the same story. Always labelled "Sample data" in the app.

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASE_KG: Record<string, number> = { Legs: 70, Back: 55, Chest: 50, Shoulders: 24, Arms: 14, Calves: 50, Abs: 0 };
const MEALS = ["Breakfast", "Lunch", "Snack", "Dinner"];

export function makeSample(library: Exercise[], today = dayNum(new Date().toISOString().slice(0, 10))) {
  const r = rng(20261217);
  const weeks = 10;
  const start = today - weeks * 7 + 1;
  const profile: Profile = {
    sex: "male", age: 34, heightCm: 180, weightKg: 84.2, waistCm: 94, bodyFatPct: 23.8, bodyFatLow: 21.2, bodyFatHigh: 26.4,
    bodyFatMethod: "Titan model (NHANES DXA)", activity: "moderate", goal: "fat_loss", pace: "steady", diet: "any",
    trainingDays: 4, equipment: "gym", programStart: isoOf(start), setupDone: true,
  };

  // weight: -0.45 kg/week, a two-week stall in the middle, +-0.5 kg water noise; weigh-ins on ~70% of days
  const weights: WeightEntry[] = [];
  let w = profile.weightKg;
  for (let d = start; d <= today; d++) {
    const week = (d - start) / 7;
    w -= week > 4 && week < 6 ? 0.005 : 0.45 / 7;
    if (r() < 0.7 || d === today) weights.push({ date: isoOf(d), kg: +(w + (r() - 0.5) * 1.0 + (new Date(d * DAY).getUTCDay() === 1 ? 0.3 : 0)).toFixed(1) });
  }

  // meals: most days 3-4 of 4 logged, weekends a little looser
  const meals: Record<string, string[]> = {};
  for (let d = start; d <= today; d++) {
    const weekday = (new Date(d * DAY).getUTCDay() + 6) % 7;
    const keep = weekday >= 5 ? 0.8 : 0.95;
    const eaten = MEALS.filter((name) => (d === today ? name !== "Dinner" && name !== "Snack" : r() < keep)).map((name) => `${weekday}-${name}`);
    if (eaten.length) meals[isoOf(d)] = eaten;
  }

  // workouts on the 4-day schedule, ~88% adherence, loads +2% a week
  const plan = buildTraining(profile.goal, profile.trainingDays, profile.equipment, library);
  const sessions: Session[] = [];
  for (let d = start; d < today; d++) {
    const weekday = (new Date(d * DAY).getUTCDay() + 6) % 7;
    const di = SCHEDULE[4].indexOf(weekday);
    if (di < 0 || r() > 0.88) continue;
    const day = plan[di];
    if (!day) continue;
    const week = Math.floor((d - start) / 7);
    const sets: SetLog[] = [];
    for (const e of day.exercises) {
      const bodyweight = e.is_bodyweight || /pull[- ]?up|chin[- ]?up|dip|push[- ]?up|plank|crunch|sit[- ]?up|burpee|leg raise|mountain/i.test(e.exercise_name);
      const base = bodyweight ? 0 : BASE_KG[e.category] ?? 20;
      const top = Number(e.reps.split("-")[1] ?? e.reps) || 10;
      for (let s = 0; s < e.sets; s++) {
        const kg = base ? Math.round((base * (1 + 0.02 * week)) / 2.5) * 2.5 : null;
        sets.push({ exerciseId: e.exercise_id, name: e.exercise_name, reps: Math.max(5, top - s - Math.floor(r() * 2)), kg });
      }
    }
    sessions.push({ id: `sample-${d}`, date: isoOf(d), day: day.name, durationSec: 2700 + Math.floor(r() * 900), sets });
  }

  profile.weightKg = weights[weights.length - 1].kg;
  return { profile, weights, meals, sessions };
}

/** Loads the sample history (fetching the exercise library if needed) and switches the app into sample mode. */
export async function startSample() {
  const [{ loadSnapshot }, { loadSample }] = await Promise.all([import("../lib/data"), import("../store/store")]);
  const library = await loadSnapshot<Exercise[]>("exercises.json");
  await loadSample(makeSample(library));
}
