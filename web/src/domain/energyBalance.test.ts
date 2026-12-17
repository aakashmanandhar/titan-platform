import { describe, expect, it } from "vitest";
import { planCalories, project, rmr } from "./energyBalance";

// Reference values produced by the Python model (ml/titan_ml/energy_balance.py) for the same person.
// If either implementation changes, this test fails until both agree again.
const person = { sex: "female" as const, age: 34, heightCm: 165, weightKg: 78, bodyFatPct: 36, activity: "light" as const };

describe("energy balance (parity with Python)", () => {
  it("matches Mifflin-St Jeor", () => expect(rmr("male", 30, 175, 70)).toBeCloseTo(1648.75));

  it("matches targets", () => {
    expect(planCalories(person, "fat_loss")).toEqual({ tdee: 2035, dailyKcal: 1535, proteinG: 156, proteinPerKg: 2.0 });
  });

  it("matches the 12-week projection", () => {
    const w = project(person, 1535, 12, true, 2.0).at(-1)!;
    expect(w.weightKg).toBeCloseTo(73.74, 1);
    expect(w.fatKg).toBeCloseTo(24.36, 1);
    expect(w.leanKg).toBeCloseTo(49.38, 1);
  });

  it("refuses intakes below the safe floor", () => {
    expect(() => project(person, 900)).toThrow();
  });
});
