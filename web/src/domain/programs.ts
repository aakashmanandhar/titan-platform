import type { Exercise, Food } from "../lib/data";
import type { Goal } from "./energyBalance";

// Rules-based training split: the goal sets volume and rep ranges, the exercise library fills slots.
const SCHEME: Record<Goal, { days: number; sets: string; reps: string; cardio: string }> = {
  fat_loss: { days: 3, sets: "3", reps: "8-12", cardio: "2 x 25 min brisk cardio" },
  recomposition: { days: 4, sets: "3-4", reps: "6-10", cardio: "1 x 20 min cardio" },
  muscle_gain: { days: 4, sets: "4", reps: "6-12", cardio: "Optional light cardio" },
  maintenance: { days: 3, sets: "3", reps: "8-12", cardio: "2 x 30 min of anything you enjoy" },
};

const DAYS: Record<number, { name: string; slots: string[] }[]> = {
  3: [
    { name: "Full body A", slots: ["Legs", "Chest", "Back", "Abs"] },
    { name: "Full body B", slots: ["Legs", "Shoulders", "Back", "Arms"] },
    { name: "Full body C", slots: ["Legs", "Chest", "Back", "Abs"] },
  ],
  4: [
    { name: "Upper A", slots: ["Chest", "Back", "Shoulders", "Arms"] },
    { name: "Lower A", slots: ["Legs", "Legs", "Abs"] },
    { name: "Upper B", slots: ["Back", "Chest", "Shoulders", "Arms"] },
    { name: "Lower B", slots: ["Legs", "Legs", "Abs"] },
  ],
};

export function buildProgram(goal: Goal, library: Exercise[], bodyweightOnly = false) {
  const s = SCHEME[goal];
  const pool = library.filter((e) => !e.is_cardio && (!bodyweightOnly || e.is_bodyweight));
  const used = new Map<string, number>();
  const pick = (cat: string, offset: number) => {
    const options = pool.filter((e) => e.category === cat);
    if (!options.length) return null;
    const n = used.get(cat) ?? 0;
    used.set(cat, n + 1);
    return options[(n + offset) % options.length];
  };
  return {
    ...s,
    days: DAYS[s.days].map((d, di) => ({
      name: d.name,
      exercises: d.slots.map((slot) => pick(slot, di)).filter((e): e is Exercise => !!e),
    })),
  };
}

// Meal plan: split the daily protein target across meals and fill each from protein-dense foods.
export function buildMeals(proteinG: number, foods: Food[], diet: "any" | "vegetarian" | "vegan") {
  const ok = foods.filter((f) => f.protein_g_100g >= 8 && (diet === "any" || f.origin === "plant" ||
    (diet === "vegetarian" && /egg|yogurt|cheese|milk/i.test(f.food_name))));
  const names = ["Breakfast", "Lunch", "Snack", "Dinner"];
  const share = [0.25, 0.3, 0.15, 0.3];
  return names.map((name, i) => {
    const food = ok[(i * 3) % Math.max(ok.length, 1)];
    const target = Math.round(proteinG * share[i]);
    if (!food) return { name, target, food: null, grams: 0, kcal: 0 };
    const grams = Math.round(((target / food.protein_g_100g) * 100) / 10) * 10;
    return { name, target, food, grams, kcal: Math.round((grams * food.energy_kcal_100g) / 100) };
  });
}
