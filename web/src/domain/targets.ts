import type { Pace, Profile } from "../store/store";
import { bmi, rfm } from "./body";
import { MIN_KCAL, tdee, type Goal, type Person } from "./energyBalance";

// Daily targets from the profile, with guardrails: weekly loss capped at 1% of body weight, intake never below
// the sex-specific floor, and no fat-loss goal for someone already under a healthy BMI.

export const PACE: Record<Pace, { label: string; pctPerWeek: number; surplus: number; note: string }> = {
  gentle: { label: "Gentle", pctPerWeek: 0.25, surplus: 150, note: "Easiest to sustain" },
  steady: { label: "Steady", pctPerWeek: 0.5, surplus: 250, note: "Recommended for most people" },
  brisk: { label: "Brisk", pctPerWeek: 0.75, surplus: 350, note: "Harder; keep protein high" },
};

export const GOAL_LABEL: Record<Goal, string> = {
  fat_loss: "Lose fat", recomposition: "Recomposition", muscle_gain: "Build muscle", maintenance: "Maintain",
};
export const GOAL_HINT: Record<Goal, string> = {
  fat_loss: "Lose fat while keeping muscle",
  recomposition: "Lose a little fat and gain muscle at the same time",
  muscle_gain: "Gain muscle with a small surplus",
  maintenance: "Hold your weight and build habits",
};

export const bodyFatOf = (p: Profile) => p.bodyFatPct ?? +rfm(p.sex, p.heightCm, p.waistCm).toFixed(1);
export const person = (p: Profile): Person => ({ sex: p.sex, age: p.age, heightCm: p.heightCm, weightKg: p.weightKg, bodyFatPct: bodyFatOf(p), activity: p.activity });

export interface Targets {
  tdee: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  proteinPerKg: number;
  weeklyChangeKg: number;
  floored: boolean;
  blocked?: string;
}

export function targetsFor(p: Profile, goal: Goal = p.goal, pace: Pace = p.pace): Targets {
  const t = p.tdeeOverride ?? tdee(person(p));
  const b = bmi(p.weightKg, p.heightCm);
  let kcal = t;
  let proteinPerKg = 1.6;
  let blocked: string | undefined;
  let floored = false;

  if (goal === "fat_loss" && b < 18.5) {
    blocked = "Your BMI is already below the healthy range, so Titan will not plan a fat-loss deficit. Maintenance or muscle gain are safer goals.";
  } else if (goal === "fat_loss") {
    const deficit = (Math.min(PACE[pace].pctPerWeek, 1) / 100) * p.weightKg * 7700 / 7;
    kcal = t - deficit;
    proteinPerKg = 2.0;
  } else if (goal === "muscle_gain") {
    kcal = t + PACE[pace].surplus;
    proteinPerKg = 1.8;
  } else if (goal === "recomposition") {
    kcal = t - 200;
    proteinPerKg = 2.0;
  }
  if (kcal < MIN_KCAL[p.sex]) {
    kcal = MIN_KCAL[p.sex];
    floored = true;
  }
  kcal = Math.round(kcal / 10) * 10;
  // protein on body weight, but capped for higher body fat (use ~lean-adjusted weight above 30 BMI)
  const proteinBase = b > 30 ? 25 * (p.heightCm / 100) ** 2 : p.weightKg;
  const proteinG = Math.round(proteinPerKg * proteinBase);
  const fatG = Math.round(Math.max(0.6 * p.weightKg, (kcal * 0.25) / 9));
  const carbsG = Math.max(0, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));
  return { tdee: Math.round(t), kcal, proteinG, carbsG, fatG, proteinPerKg, weeklyChangeKg: +(((kcal - t) * 7) / 7700).toFixed(2), floored, blocked };
}
