import { describe, expect, it } from "vitest";
import { assignPhenotype, consistency, correlation, dayNum, epley, etaTo, forecast, isoOf, measuredMaintenance, rateOf, strengthTrend, trendWeight } from "./analytics";

const start = dayNum("2026-10-01");
// 8 weeks losing 0.5 kg a week, with +-0.4 kg day-to-day noise
const weights = Array.from({ length: 56 }, (_, i) => ({ date: isoOf(start + i), kg: +(85 - (0.5 / 7) * i + (i % 3 === 0 ? 0.4 : i % 3 === 1 ? -0.4 : 0)).toFixed(2) }));

describe("trend weight and rate", () => {
  const trend = trendWeight(weights);
  it("smooths noise and fills every day", () => {
    expect(trend).toHaveLength(56);
    const jumps = trend.slice(1).map((p, i) => Math.abs(p.trend - trend[i].trend));
    expect(Math.max(...jumps)).toBeLessThan(0.2);
  });
  it("recovers the true weekly rate", () => {
    const r = rateOf(trend)!;
    expect(r.kgPerWeek).toBeGreaterThan(-0.6);
    expect(r.kgPerWeek).toBeLessThan(-0.4);
  });
  it("forecasts a widening band and an arrival date", () => {
    const r = rateOf(trend)!;
    const f = forecast(r, 56);
    expect(f[f.length - 1].hi - f[f.length - 1].lo).toBeGreaterThan(f[1].hi - f[1].lo);
    expect(etaTo(r, r.lastTrend - 2)).toBeGreaterThan(r.lastDay);
    expect(etaTo(r, r.lastTrend + 2)).toBeNull(); // moving away from it
  });
});

describe("measured maintenance", () => {
  it("adds the energy of the weight lost to the average intake", () => {
    const trend = trendWeight(weights);
    const intake = new Map(trend.map((p) => [p.day, 2000]));
    const m = measuredMaintenance(intake, trend)!;
    // losing ~0.5 kg/week = ~550 kcal/day deficit
    expect(m.kcal).toBeGreaterThan(2400);
    expect(m.kcal).toBeLessThan(2700);
    expect(m.confidence).toBe("high");
  });
  it("needs enough logged days", () => {
    expect(measuredMaintenance(new Map([[start, 2000]]), trendWeight(weights))).toBeNull();
  });
});

describe("consistency, strength and correlation", () => {
  it("scores planned training days on meals and the workout", () => {
    const today = dayNum("2026-12-14"); // a Monday
    const days = consistency({ "2026-12-14": ["a", "b", "c", "d"] }, [{ id: "s", date: "2026-12-14", day: "A", durationSec: 1, sets: [] }], [0], 7, today);
    expect(days[days.length - 1]).toMatchObject({ planned: true, trained: true, score: 1 });
  });
  it("tracks the best estimated one-rep max", () => {
    expect(epley(100, 5)).toBeCloseTo(116.67, 1);
    const sessions = [60, 62.5, 65].map((kg, i) => ({ id: String(i), date: isoOf(start + i * 7), day: "A", durationSec: 1, sets: [{ exerciseId: 1, name: "Squat", reps: 8, kg }] }));
    expect(strengthTrend(sessions)!.points.map((p) => p.e1rm)).toEqual([76, 79.2, 82.3]);
  });
  it("returns null for flat data", () => {
    expect(correlation([1, 1, 1, 1], [1, 2, 3, 4])).toBeNull();
    expect(correlation([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1);
  });
});

describe("calendar days", () => {
  it("map a date to the same whole day number in every time zone", () => {
    const n = dayNum("2026-12-14");
    expect(Number.isInteger(n)).toBe(true);
    expect(isoOf(n)).toBe("2026-12-14");
    expect((new Date(n * 86_400_000).getUTCDay() + 6) % 7).toBe(0); // a Monday
    expect(dayNum("2026-12-15") - n).toBe(1);
  });
});

describe("phenotype", () => {
  const model = {
    scaler_mean: [0, 18, 0.57], scaler_scale: [1, 3.4, 0.1],
    sex_bf_stats: { "1": { mean: 28, std: 6 }, "0": { mean: 40, std: 6.5 } },
    phenotypes: [
      { code: "lean", label: "Lean", program_focus: "muscle_gain", population_share: 0.2, centroid: { body_fat_pct: 20, lmi: 16 }, _scaled_center: [-1.4, -0.8, -1.1] },
      { code: "higher", label: "Higher fat", program_focus: "fat_loss", population_share: 0.2, centroid: { body_fat_pct: 40, lmi: 19 }, _scaled_center: [0.8, 0.3, 0.7] },
    ],
  };
  it("picks the nearest centroid", () => {
    expect(assignPhenotype(model, "male", 34, 95, 178, 104)!.code).toBe("higher");
    expect(assignPhenotype(model, "male", 18, 64, 180, 76)!.code).toBe("lean");
  });
  it("needs the per-sex statistics", () => {
    expect(assignPhenotype({ ...model, sex_bf_stats: undefined }, "male", 30, 80, 180, 90)).toBeNull();
  });
});
