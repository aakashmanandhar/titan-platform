// Personal analytics, computed on the device from your own logs. Nothing here calls a server.
//
// - Trend weight: an exponentially smoothed daily series (alpha 0.1), so water and salt swings
//   don't hide the real direction. Gaps are filled by carrying the trend forward.
// - Rate and forecast: least-squares slope of the trend over the last 4 weeks, with a band that
//   widens with distance from the data (standard error of the slope plus residual noise).
// - Measured maintenance: energy balance run backwards. Average logged intake plus the energy
//   implied by the trend's change (7,700 kcal per kg) gives what you actually burn.
// - Consistency, training volume and an estimated one-rep max (Epley) from logged sets.
// - Body type: nearest NHANES phenotype centroid, using the same scaling as the training job.

import type { Exercise } from "../lib/data";
import type { Session, WeightEntry } from "../store/store";
import type { Sex } from "./energyBalance";

export const DAY = 86_400_000;
export const KCAL_PER_KG = 7700;
// Calendar dates are handled as whole "day numbers" (days since 1970-01-01), independent of time zone:
// a YYYY-MM-DD string always maps to the same integer, wherever the code runs.
export const dayNum = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
};
export const isoOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
/** The user's own calendar date (local time), as YYYY-MM-DD. */
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const todayNum = () => dayNum(localDate());
/** Format a day number for display, without the viewer's time zone shifting it to a neighbouring day. */
export const fmtDayNum = (n: number, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(n * DAY).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });

export interface TrendPoint { day: number; raw?: number; trend: number }

/** Daily exponentially smoothed weight from irregular weigh-ins. */
export function trendWeight(weights: WeightEntry[], alpha = 0.1): TrendPoint[] {
  if (!weights.length) return [];
  const byDay = new Map(weights.map((w) => [dayNum(w.date), w.kg]));
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const out: TrendPoint[] = [];
  let t = byDay.get(days[0])!;
  for (let d = days[0]; d <= days[days.length - 1]; d++) {
    const raw = byDay.get(d);
    if (raw != null) t = t + alpha * (raw - t);
    out.push({ day: d, raw, trend: +t.toFixed(2) });
  }
  return out;
}

export interface Rate { kgPerWeek: number; se: number; sigma: number; n: number; lastDay: number; lastTrend: number }

/** Least-squares slope of the trend over the last `window` days. */
export function rateOf(trend: TrendPoint[], window = 28): Rate | null {
  const pts = trend.slice(-window);
  if (pts.length < 10) return null;
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.day, 0) / n;
  const my = pts.reduce((s, p) => s + p.trend, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of pts) { sxx += (p.day - mx) ** 2; sxy += (p.day - mx) * (p.trend - my); }
  const slope = sxy / sxx;
  // residuals of the raw weigh-ins around the fitted line: the day-to-day noise
  const raws = pts.filter((p) => p.raw != null);
  const resid = raws.map((p) => p.raw! - (my + slope * (p.day - mx)));
  const sigma = resid.length > 2 ? Math.sqrt(resid.reduce((s, r) => s + r * r, 0) / (resid.length - 2)) : 0.5;
  const se = sigma / Math.sqrt(sxx);
  const last = pts[pts.length - 1];
  return { kgPerWeek: slope * 7, se: se * 7, sigma, n: raws.length, lastDay: last.day, lastTrend: last.trend };
}

export interface ForecastPoint { day: number; mid: number; lo: number; hi: number }

/** Straight-line forecast from the trend, with an 80% band. */
export function forecast(rate: Rate, days = 56, step = 7): ForecastPoint[] {
  const z = 1.28;
  const out: ForecastPoint[] = [];
  for (let d = 0; d <= days; d += step) {
    const mid = rate.lastTrend + (rate.kgPerWeek / 7) * d;
    const spread = z * Math.sqrt(((rate.se / 7) * d) ** 2 + (rate.sigma * 0.35) ** 2 * (d > 0 ? 1 : 0));
    out.push({ day: rate.lastDay + d, mid: +mid.toFixed(2), lo: +(mid - spread).toFixed(2), hi: +(mid + spread).toFixed(2) });
  }
  return out;
}

/** Day on which the forecast crosses `target`, if within a year. */
export function etaTo(rate: Rate, target: number): number | null {
  const perDay = rate.kgPerWeek / 7;
  const gap = target - rate.lastTrend;
  if (Math.abs(perDay) < 1e-3 || Math.sign(gap) !== Math.sign(perDay)) return null;
  const d = gap / perDay;
  return d > 365 ? null : Math.round(rate.lastDay + d);
}

export interface Maintenance { kcal: number; intake: number; days: number; loggedDays: number; confidence: "low" | "medium" | "high" }

/** Measured maintenance from logged intake and the trend's change over the same window. */
export function measuredMaintenance(intakeByDay: Map<number, number>, trend: TrendPoint[], window = 28): Maintenance | null {
  if (trend.length < 15) return null;
  const end = trend[trend.length - 1].day;
  const start = Math.max(trend[0].day, end - window + 1);
  const logged = [...intakeByDay.entries()].filter(([d, k]) => d >= start && d <= end && k > 0);
  if (logged.length < 10) return null;
  const intake = logged.reduce((s, [, k]) => s + k, 0) / logged.length;
  const tStart = trend.find((p) => p.day === start)?.trend ?? trend[0].trend;
  const tEnd = trend[trend.length - 1].trend;
  const days = end - start;
  if (days < 14) return null;
  const kcal = intake - ((tEnd - tStart) * KCAL_PER_KG) / days;
  const share = logged.length / (days + 1);
  return { kcal: Math.round(kcal / 10) * 10, intake: Math.round(intake), days, loggedDays: logged.length, confidence: share > 0.8 && days >= 21 ? "high" : share > 0.5 ? "medium" : "low" };
}

export interface DayScore { day: number; score: number; meals: number; trained: boolean; planned: boolean }

/** 0-1 score per day: share of planned meals logged, plus the workout on training days. */
export function consistency(mealsByDate: Record<string, string[]>, sessions: Session[], trainingWeekdays: number[], days = 84, today = todayNum()): DayScore[] {
  const trainedDays = new Set(sessions.map((s) => dayNum(s.date)));
  const out: DayScore[] = [];
  for (let d = today - days + 1; d <= today; d++) {
    const meals = (mealsByDate[isoOf(d)] ?? []).length;
    const weekday = (new Date(d * DAY).getUTCDay() + 6) % 7;
    const planned = trainingWeekdays.includes(weekday);
    const trained = trainedDays.has(d);
    const mealPart = Math.min(meals, 4) / 4;
    const score = planned ? 0.6 * mealPart + 0.4 * (trained ? 1 : 0) : Math.min(1, mealPart + (trained ? 0.25 : 0));
    out.push({ day: d, score: +score.toFixed(2), meals, trained, planned });
  }
  return out;
}

/** Working sets per body part over the last `days`, from logged sessions. */
export function weeklySets(sessions: Session[], library: Exercise[], days = 7, today = todayNum()): { part: string; sets: number }[] {
  const cat = new Map(library.map((e) => [e.exercise_id, e.category]));
  const counts = new Map<string, number>();
  for (const s of sessions) {
    if (today - dayNum(s.date) >= days) continue;
    for (const set of s.sets) {
      const part = cat.get(set.exerciseId) ?? "Other";
      counts.set(part, (counts.get(part) ?? 0) + 1);
    }
  }
  return ["Chest", "Back", "Shoulders", "Arms", "Legs"].map((part) => ({ part, sets: counts.get(part) ?? 0 }));
}

export const epley = (kg: number, reps: number) => kg * (1 + reps / 30);

/** Best estimated one-rep max per session for the main loaded lift (the one with the most total volume). */
export function strengthTrend(sessions: Session[]): { name: string; points: { day: number; e1rm: number }[] } | null {
  const freq = new Map<number, { name: string; n: number }>();
  for (const s of sessions) for (const set of s.sets) if (set.kg && set.kg > 0) {
    const f = freq.get(set.exerciseId) ?? { name: set.name, n: 0 };
    f.n += set.kg * set.reps;
    freq.set(set.exerciseId, f);
  }
  const top = [...freq.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  if (!top) return null;
  const points = sessions
    .map((s) => {
      const best = Math.max(0, ...s.sets.filter((x) => x.exerciseId === top[0] && x.kg).map((x) => epley(x.kg!, x.reps)));
      return { day: dayNum(s.date), e1rm: +best.toFixed(1) };
    })
    .filter((p) => p.e1rm > 0)
    .sort((a, b) => a.day - b.day);
  return points.length >= 2 ? { name: top[1].name, points } : null;
}

/** Pearson correlation; null when there is too little variation to say anything. */
export function correlation(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 4) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

export interface PhenotypeModel {
  scaler_mean: number[];
  scaler_scale: number[];
  phenotypes: { code: string; label: string; program_focus: string; population_share: number; centroid: { body_fat_pct: number; lmi: number }; _scaled_center: number[] }[];
  sex_bf_stats?: Record<string, { mean: number; std: number }>;
}

/** Nearest body-composition phenotype, mirroring ml/titan_ml/phenotypes.py:assign. */
export function assignPhenotype(model: PhenotypeModel, sex: Sex, bodyFatPct: number, weightKg: number, heightCm: number, waistCm: number) {
  const stats = model.sex_bf_stats?.[sex === "male" ? "1" : "0"];
  if (!stats) return null;
  const lean = weightKg * (1 - bodyFatPct / 100);
  const x = [(bodyFatPct - stats.mean) / stats.std, lean / (heightCm / 100) ** 2, waistCm / heightCm];
  const z = x.map((v, i) => (v - model.scaler_mean[i]) / model.scaler_scale[i]);
  const ranked = model.phenotypes
    .map((p) => ({ p, d: Math.sqrt(p._scaled_center.reduce((s, c, i) => s + (z[i] - c) ** 2, 0)) }))
    .sort((a, b) => a.d - b.d);
  return { ...ranked[0].p, distance: ranked[0].d, lmi: x[1], runnerUp: ranked[1]?.p.label };
}
