import { describe, expect, it } from "vitest";
import { allowed, dayTotals, mealPlanForDay, prettyFood, type FoodItem } from "./meals";

const f = (fdc_id: number, food_name: string, food_group: string, origin: FoodItem["origin"], kcal: number, p: number, c = 0, fat = 0): FoodItem => ({
  fdc_id, food_name, food_group, origin, energy_kcal_100g: kcal, protein_g_100g: p, carbs_g_100g: c, fat_g_100g: fat, protein_g_per_100kcal: (p / kcal) * 100, is_meal_friendly: true,
});
const FOODS = [
  f(1, "Yogurt, Greek, plain, nonfat", "dairy", "animal", 59, 10, 3.6, 0.4),
  f(2, "Tofu, extra firm, prepared with nigari", "legume_soy", "plant", 83, 10, 2, 5),
  f(3, "Bread, whole-wheat, commercially prepared", "grain", "plant", 254, 12, 43, 3.5),
  f(4, "Bagels, multigrain", "grain", "plant", 250, 10, 49, 1.5),
  f(5, "Chicken, broilers or fryers, breast, meat only, cooked, roasted", "poultry", "animal", 165, 31, 0, 3.6),
  f(6, "Lentils, mature seeds, cooked, boiled, without salt", "legume_soy", "plant", 116, 9, 20, 0.4),
  f(7, "Quinoa, uncooked", "grain", "plant", 368, 14, 64, 6),
  f(8, "Pasta, dry, enriched", "grain", "plant", 371, 13, 75, 1.5),
  f(9, "Nuts, almonds", "nut_seed", "plant", 579, 21, 22, 50),
  f(10, "Fish, tilapia, cooked, dry heat", "fish_seafood", "animal", 128, 26, 0, 2.7),
  f(11, "Vitasoy USA Azumaya, Firm Tofu", "legume_soy", "plant", 90, 10, 2, 5),
];

describe("meal plan", () => {
  it("lands within 10% of the calorie target", () => {
    for (let d = 0; d < 7; d++) {
      const t = dayTotals(mealPlanForDay(d, 2200, 150, FOODS, "any"));
      expect(Math.abs(t.kcal - 2200) / 2200).toBeLessThan(0.1);
    }
  });
  it("keeps vegan plans plant-only and skips branded rows", () => {
    for (let d = 0; d < 7; d++) for (const m of mealPlanForDay(d, 1800, 110, FOODS, "vegan")) for (const i of m.items) {
      expect(i.food.origin).toBe("plant");
      expect(i.food.fdc_id).not.toBe(11);
    }
    expect(allowed(FOODS[10], "any")).toBe(false);
  });
  it("labels dry staples by dry weight", () => {
    expect(prettyFood("Quinoa, uncooked")).toMatch(/Quinoa/);
    expect(prettyFood("Pasta, dry, enriched")).toBe("Pasta (dry weight)");
  });
});
