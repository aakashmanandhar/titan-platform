import type { Diet } from "../store/store";

// Weekly meal plan from the USDA protein foods (gold snapshot). Each meal pairs a protein anchor with a base
// sized to fill the meal's calories, in grams rounded to 5. Deterministic per day, so a plan is stable.

export interface FoodItem {
  fdc_id: number;
  food_name: string;
  food_group: string;
  energy_kcal_100g: number;
  protein_g_100g: number;
  fat_g_100g: number | null;
  carbs_g_100g: number | null;
  protein_g_per_100kcal: number;
  origin: "plant" | "animal" | "mixed";
  is_meal_friendly?: boolean;
}

export interface Portion { food: FoodItem; grams: number; kcal: number; protein: number; carbs: number; fat: number }
export interface Meal { id: string; name: "Breakfast" | "Lunch" | "Snack" | "Dinner"; time: string; items: Portion[]; kcal: number; protein: number; carbs: number; fat: number }

// Everyday foods per role, matched against USDA names; the group lists are the fallback when a pattern finds nothing.
const P = {
  breakfastProtein: /^(Yogurt, Greek, plain|Cheese, cottage, lowfat|Egg, whole, cooked, (scrambled|poached|hard-boiled|omelet)|Tofu, (extra )?firm|Egg, white, raw, fresh)/i,
  breakfastBase: /^(Bread, (whole-wheat|rye|oatmeal|multi-grain)|Bagels, (wheat|multigrain|oat bran)|Nuts, almonds$|Peanut butter, smooth style|Seeds, hemp seed, hulled)/i,
  mainProtein: /^(Chicken, broilers or fryers, breast, meat only, cooked, (roasted|grilled)|Turkey, whole, meat only, cooked, roasted|Turkey, ground, (93% lean|fat free).*(cooked|broiled)|Fish, (salmon, (atlantic|pink|sockeye)|cod, (atlantic|pacific)|tilapia|haddock|pollock|halibut|trout, rainbow).*cooked|Fish, tuna, light, canned in water|Crustaceans, shrimp, cooked|Beef, ground, (90|93|95)% lean.*(broiled|pan-browned)|Pork, fresh, loin, tenderloin.*roasted|Lentils, mature seeds, cooked, boiled, without salt|Beans, (black|kidney|pinto|navy), mature seeds, cooked, boiled, without salt|Tofu, (extra )?firm|Tempeh, cooked|Edamame, frozen, prepared)/i,
  mainBase: /^(Pasta, (dry, enriched|fresh-refrigerated, plain, as purchased)|Quinoa, uncooked|Bulgur, dry|Couscous, dry|Bread, whole-wheat, commercially prepared$|Lentils, mature seeds, cooked, boiled, without salt|Beans, (black|kidney|pinto), mature seeds, cooked, boiled, without salt)/i,
  snack: /^(Yogurt, Greek, plain, (nonfat|lowfat)|Cheese, cottage, lowfat|Nuts, almonds$|Peanuts, all types, dry-roasted, without salt|Edamame, frozen, prepared|Egg, whole, cooked, hard-boiled|Seeds, pumpkin and squash seed kernels, dried|Cheese, (mozzarella, part skim|swiss, low fat))/i,
};

const SLOTS = [
  { name: "Breakfast", time: "08:00", share: 0.25, anchor: P.breakfastProtein, base: P.breakfastBase, anchorGroups: ["dairy", "egg", "legume_soy"], baseGroups: ["grain", "nut_seed"] },
  { name: "Lunch", time: "12:30", share: 0.3, anchor: P.mainProtein, base: P.mainBase, anchorGroups: ["poultry", "fish_seafood", "legume_soy", "meat"], baseGroups: ["grain", "legume_soy"] },
  { name: "Snack", time: "16:00", share: 0.15, anchor: P.snack, base: null, anchorGroups: ["dairy", "nut_seed", "legume_soy"], baseGroups: [] },
  { name: "Dinner", time: "19:00", share: 0.3, anchor: P.mainProtein, base: P.mainBase, anchorGroups: ["fish_seafood", "meat", "poultry", "legume_soy"], baseGroups: ["grain", "legume_soy"] },
] as const;

const BRAND = /\b[A-Z]{3,}\b(?!'s)/;
const SKIP = /\b(babyfood|infant|liver|kidney|heart|brain|tongue|tripe|giblets|variety meats|spleen|lungs|gizzard|blood|feet|ears|chitterlings|mechanically|separated|imitation|salted|pickled)\b/i;

export function allowed(f: FoodItem, diet: Diet) {
  if (f.is_meal_friendly === false) return false;
  if (SKIP.test(f.food_name) || BRAND.test(f.food_name.replace(/\(Includes.*\)/, ""))) return false;
  if (diet === "vegan") return f.origin === "plant";
  if (diet === "vegetarian") return f.origin === "plant" || f.food_group === "dairy" || f.food_group === "egg";
  return f.origin !== "mixed";
}

/** "Chicken, broilers or fryers, breast, meat only, cooked, roasted" -> "Chicken breast, roasted" */
const NOISE = /^(broilers or fryers|dry|uncooked|mature seeds|cooked|boiled|without salt|with salt|as purchased|commercially prepared|enriched|meat only|meat and skin|separable lean only|separable lean and fat|all grades|choice|select|ns as to .*|trimmed to .*|includes .*|fresh|whole|boneless|skinless|commercial|prepared|plain|regular|unenriched|enriched)$/i;
const COOK = /(cooked|roasted|grilled|broiled|baked|braised|boiled|canned|smoked|pan-fried|steamed|dry heat|moist heat|hard-boiled|scrambled|poached)/i;
export function prettyFood(name: string) {
  const parts = name.split(",").map((s) => s.trim()).filter(Boolean);
  const head = parts[0];
  const detail = parts.slice(1).find((p) => !NOISE.test(p) && !COOK.test(p) && p.length < 28);
  const cook = parts.slice(1).find((p) => COOK.test(p));
  let out = detail ? `${head}, ${detail.toLowerCase()}` : head;
  if (cook) out += ` (${cook.toLowerCase().replace(/,.*/, "")})`;
  else if (/\b(dry|uncooked)\b/i.test(name)) out += " (dry weight)";
  return out.length > 46 ? `${out.slice(0, 44).trimEnd()}…` : out;
}

function portion(food: FoodItem, grams: number): Portion {
  const f = grams / 100;
  return {
    food, grams, kcal: Math.round(food.energy_kcal_100g * f), protein: +(food.protein_g_100g * f).toFixed(1),
    carbs: +((food.carbs_g_100g ?? 0) * f).toFixed(1), fat: +((food.fat_g_100g ?? 0) * f).toFixed(1),
  };
}
const round5 = (g: number) => Math.max(10, Math.round(g / 5) * 5);

function ranked(foods: FoodItem[], pattern: RegExp | null, groups: readonly string[]) {
  const preferred = pattern ? foods.filter((f) => pattern.test(f.food_name)) : [];
  // dedupe near-identical USDA rows (same first two name parts)
  const seen = new Set<string>();
  const uniq = (xs: FoodItem[]) => xs.filter((f) => {
    const k = f.food_name.split(",").slice(0, 2).join(",").toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (preferred.length >= 2) return uniq(preferred.sort((a, b) => a.food_name.localeCompare(b.food_name)));
  // fallback: generic, protein-dense foods first; shorter names are usually the everyday version
  return uniq(
    foods
      .filter((f) => groups.includes(f.food_group))
      .map((f) => ({ f, s: f.protein_g_per_100kcal - f.food_name.length / 12 }))
      .sort((a, b) => b.s - a.s)
      .slice(0, 40)
      .map((x) => x.f),
  );
}

export function mealPlanForDay(day: number, kcal: number, proteinG: number, foods: FoodItem[], diet: Diet): Meal[] {
  const first = buildDay(day, kcal, proteinG, foods, diet);
  // portions are built per meal; one rescale brings the day within a few percent of the calorie target
  const got = dayTotals(first).kcal;
  if (!got) return first;
  const f = Math.min(1.6, Math.max(0.7, kcal / got));
  return first.map((m) => {
    const items = m.items.map((p) => portion(p.food, round5(p.grams * f)));
    const sum = (k: "kcal" | "protein" | "carbs" | "fat") => +items.reduce((s, p) => s + p[k], 0).toFixed(k === "kcal" ? 0 : 1);
    return { ...m, items, kcal: sum("kcal"), protein: sum("protein"), carbs: sum("carbs"), fat: sum("fat") };
  });
}

function buildDay(day: number, kcal: number, proteinG: number, foods: FoodItem[], diet: Diet): Meal[] {
  const ok = foods.filter((f) => allowed(f, diet));
  return SLOTS.map((slot, i) => {
    const anchors = ranked(ok, slot.anchor, slot.anchorGroups);
    const bases = slot.base ? ranked(ok, slot.base, slot.baseGroups) : [];
    const mealKcal = kcal * slot.share;
    const mealProtein = proteinG * slot.share;
    const items: Portion[] = [];
    const anchor = anchors.length ? anchors[(day * 7 + i * 3) % anchors.length] : undefined;
    if (anchor) {
      const g = Math.min(round5(((mealProtein * 0.8) / anchor.protein_g_100g) * 100), slot.name === "Snack" ? 200 : 300);
      items.push(portion(anchor, Math.min(g, round5((mealKcal * 0.85 * 100) / anchor.energy_kcal_100g))));
    }
    const used = items.reduce((s, p) => s + p.kcal, 0);
    const base = bases.length ? bases.find((b, k) => k >= (day * 5 + i * 2) % bases.length && b.fdc_id !== anchor?.fdc_id) ?? bases[0] : undefined;
    if (base && mealKcal - used > 60) {
      const dry = /\b(dry|uncooked)\b/i.test(base.food_name);
      const cap = base.food_group === "nut_seed" || /peanut butter/i.test(base.food_name) ? 40 : dry ? 100 : 200;
      items.push(portion(base, Math.min(cap, round5(((mealKcal - used) * 100) / base.energy_kcal_100g))));
    }
    const sum = (k: "kcal" | "protein" | "carbs" | "fat") => +items.reduce((s, p) => s + p[k], 0).toFixed(k === "kcal" ? 0 : 1);
    return { id: `${day}-${slot.name}`, name: slot.name, time: slot.time, items, kcal: sum("kcal"), protein: sum("protein"), carbs: sum("carbs"), fat: sum("fat") };
  });
}

export function dayTotals(meals: Meal[]) {
  return meals.reduce((t, m) => ({ kcal: t.kcal + m.kcal, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

/** 0 = Monday ... 6 = Sunday */
export const weekday = (d = new Date()) => (d.getDay() + 6) % 7;
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
