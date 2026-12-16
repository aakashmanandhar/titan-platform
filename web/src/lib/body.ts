import type { Sex } from "./energyBalance";

export const bmi = (weightKg: number, heightCm: number) => weightKg / (heightCm / 100) ** 2;

export function bmiCategory(v: number): { label: string; tone: "ok" | "warn" | "alert" } {
  if (v < 18.5) return { label: "Underweight", tone: "warn" };
  if (v < 25) return { label: "Healthy range", tone: "ok" };
  if (v < 30) return { label: "Overweight", tone: "warn" };
  return { label: "Obesity range", tone: "alert" };
}

/** Relative Fat Mass (Woolcott & Bergman 2018): offline fallback when the API is unreachable. */
export const rfm = (sex: Sex, heightCm: number, waistCm: number) => 64 - 20 * (heightCm / waistCm) + (sex === "female" ? 12 : 0);

/** Broad body-fat bands (ACE-style), used only for plain-language context. */
export function bodyFatBand(sex: Sex, pct: number): string {
  const cuts = sex === "male" ? [6, 14, 18, 25] : [14, 21, 25, 32];
  const names = ["Essential", "Athletic", "Fit", "Average", "Above average"];
  const i = cuts.findIndex((c) => pct < c);
  return names[i === -1 ? names.length - 1 : i];
}

export const waistToHeight = (waistCm: number, heightCm: number) => waistCm / heightCm;
