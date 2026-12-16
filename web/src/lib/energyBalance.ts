// Client-side port of ml/titan_ml/energy_balance.py (kept in sync by tests on both sides).
// Hall et al. (2011) energy balance with Forbes partitioning, adaptive thermogenesis and safety floors.

export type Sex = "male" | "female";
export type Activity = "sedentary" | "light" | "moderate" | "very";
export type Goal = "fat_loss" | "recomposition" | "muscle_gain" | "maintenance";

export interface Person {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct: number;
  activity: Activity;
}

export interface Week {
  week: number;
  weightKg: number;
  fatKg: number;
  leanKg: number;
  bodyFatPct: number;
  tdee: number;
}

const RHO_FAT = 9440;
const RHO_LEAN = 1816;
const FORBES_C = 10.4;
export const ACTIVITY: Record<Activity, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725 };
export const MIN_KCAL: Record<Sex, number> = { male: 1500, female: 1200 };

export const rmr = (sex: Sex, age: number, heightCm: number, weightKg: number) =>
  10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);

export const tdee = (p: Person, weightKg = p.weightKg) => rmr(p.sex, p.age, p.heightCm, weightKg) * ACTIVITY[p.activity];

export interface Targets {
  tdee: number;
  dailyKcal: number;
  proteinG: number;
  proteinPerKg: number;
}

export function planCalories(p: Person, goal: Goal): Targets {
  const t = tdee(p);
  let kcal = t;
  let protein = 1.6;
  if (goal === "fat_loss") {
    kcal = Math.max(t - Math.min(500, (0.01 * p.weightKg * 7700) / 7), MIN_KCAL[p.sex]);
    protein = 2.0;
  } else if (goal === "muscle_gain") {
    kcal = t + 250;
    protein = 1.8;
  } else if (goal === "recomposition") {
    kcal = t - 200;
    protein = 2.0;
  }
  return { tdee: Math.round(t), dailyKcal: Math.round(kcal), proteinG: Math.round(protein * p.weightKg), proteinPerKg: protein };
}

export function project(p: Person, dailyKcal: number, weeks = 16, resistanceTraining = true, proteinPerKg = 1.6): Week[] {
  if (dailyKcal < MIN_KCAL[p.sex]) throw new Error(`Intake below the safe floor of ${MIN_KCAL[p.sex]} kcal/day`);
  let fat = (p.weightKg * p.bodyFatPct) / 100;
  let lean = p.weightKg - fat;
  const baseline = tdee(p);
  const trained = resistanceTraining && proteinPerKg >= 1.6;
  const out: Week[] = [{ week: 0, weightKg: p.weightKg, fatKg: fat, leanKg: lean, bodyFatPct: p.bodyFatPct, tdee: Math.round(baseline) }];
  for (let week = 1; week <= weeks; week++) {
    let expenditure = tdee(p, fat + lean);
    expenditure -= 0.12 * Math.max(baseline - dailyKcal, 0) * Math.min(week / 8, 1);
    const balance = (dailyKcal - expenditure) * 7;
    let leanShare = FORBES_C / (FORBES_C + fat);
    if (balance < 0) leanShare *= trained ? 0.45 : 1;
    else leanShare = Math.min(leanShare * (trained ? 2.2 : 1), 0.75);
    const rho = leanShare * RHO_LEAN + (1 - leanShare) * RHO_FAT;
    const dw = balance / rho;
    lean += dw * leanShare;
    fat = Math.max(fat + dw * (1 - leanShare), 0.05 * (fat + lean));
    out.push({ week, weightKg: fat + lean, fatKg: fat, leanKg: lean, bodyFatPct: (100 * fat) / (fat + lean), tdee: Math.round(expenditure) });
  }
  return out;
}
