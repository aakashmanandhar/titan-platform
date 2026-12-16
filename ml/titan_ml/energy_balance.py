"""Week-by-week body-composition projection from an energy balance model.

Simplified from Hall et al. (2011, Lancet 378:826) dynamic model:
- Energy densities: fat tissue 9,440 kcal/kg, lean tissue 1,816 kcal/kg.
- Partition of weight change between fat and lean follows Forbes' rule, p = C / (C + F),
  with C = 10.4 kg (fraction of change that is lean, F = fat mass).
- Expenditure is recomputed every week (Mifflin-St Jeor RMR x activity factor) with a small
  adaptive-thermogenesis term, so loss slows over time instead of the linear "3,500 kcal = 1 lb" myth.
- Resistance training with adequate protein (>= 1.6 g/kg) reduces the lean share of loss and
  allows lean gain in a surplus. These multipliers are documented modelling assumptions.

The web app runs the same model client-side (web/src/lib/energyBalance.ts); tests keep them aligned.
"""

from __future__ import annotations

from dataclasses import dataclass

RHO_FAT, RHO_LEAN, FORBES_C = 9440.0, 1816.0, 10.4
ACTIVITY = {"sedentary": 1.2, "light": 1.375, "moderate": 1.55, "very": 1.725}
MIN_KCAL = {"male": 1500, "female": 1200}         # floor below which no plan is generated


@dataclass
class Person:
    sex: str
    age: int
    height_cm: float
    weight_kg: float
    body_fat_pct: float
    activity: str = "light"


def rmr(sex: str, age: int, height_cm: float, weight_kg: float) -> float:
    s = 5 if sex == "male" else -161
    return 10 * weight_kg + 6.25 * height_cm - 5 * age + s


def tdee(p: Person, weight_kg: float | None = None) -> float:
    return rmr(p.sex, p.age, p.height_cm, weight_kg or p.weight_kg) * ACTIVITY[p.activity]


def project(p: Person, daily_kcal: float, weeks: int = 16, resistance_training: bool = True,
            protein_g_per_kg: float = 1.6) -> list[dict]:
    if daily_kcal < MIN_KCAL[p.sex]:
        raise ValueError(f"Intake below the safe floor of {MIN_KCAL[p.sex]} kcal/day")
    fat = p.weight_kg * p.body_fat_pct / 100
    lean = p.weight_kg - fat
    baseline_tdee = tdee(p)
    trained = resistance_training and protein_g_per_kg >= 1.6
    out = [{"week": 0, "weight_kg": round(p.weight_kg, 2), "fat_kg": round(fat, 2),
            "lean_kg": round(lean, 2), "body_fat_pct": round(p.body_fat_pct, 1),
            "tdee": round(baseline_tdee)}]
    for week in range(1, weeks + 1):
        w = fat + lean
        expenditure = tdee(p, w)
        deficit_now = expenditure - daily_kcal
        # adaptive thermogenesis: expenditure falls a little more than weight alone predicts
        expenditure -= 0.12 * max(baseline_tdee - daily_kcal, 0) * min(week / 8, 1)
        balance = (daily_kcal - expenditure) * 7                           # kcal this week
        lean_share = FORBES_C / (FORBES_C + fat)
        if balance < 0:
            lean_share *= 0.45 if trained else 1.0
        else:
            lean_share = min(lean_share * (2.2 if trained else 1.0), 0.75)
        rho = lean_share * RHO_LEAN + (1 - lean_share) * RHO_FAT
        dw = balance / rho
        lean += dw * lean_share
        fat = max(fat + dw * (1 - lean_share), 0.05 * (fat + lean))
        out.append({"week": week, "weight_kg": round(fat + lean, 2), "fat_kg": round(fat, 2),
                    "lean_kg": round(lean, 2), "body_fat_pct": round(100 * fat / (fat + lean), 1),
                    "tdee": round(expenditure), "daily_deficit": round(deficit_now)})
    return out


def plan_calories(p: Person, goal: str) -> dict:
    """Calorie and protein targets with safety caps (max ~1%/week loss, safe floors)."""
    t = tdee(p)
    if goal == "fat_loss":
        kcal = max(t - min(500, 0.01 * p.weight_kg * 7700 / 7), MIN_KCAL[p.sex])
        protein = 2.0
    elif goal == "muscle_gain":
        kcal, protein = t + 250, 1.8
    elif goal == "recomposition":
        kcal, protein = t - 200, 2.0
    else:
        kcal, protein = t, 1.6
    return {"tdee": round(t), "daily_kcal": round(kcal), "protein_g": round(protein * p.weight_kg),
            "protein_g_per_kg": protein}
