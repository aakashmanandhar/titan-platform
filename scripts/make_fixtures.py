"""Generate small, deterministic, clearly SYNTHETIC bronze fixtures for CI.

CI runs the full dbt + ML pipeline on these files (no network, no credentials). They mimic the
schema of each real source, never its content. Real data is only ever pulled by the Dagster assets.

    python scripts/make_fixtures.py
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "lake" / "bronze"
rng = np.random.default_rng(42)
NOW = datetime(2026, 1, 1, tzinfo=timezone.utc).isoformat()


def lineage(df: pd.DataFrame, source: str) -> pd.DataFrame:
    df["_source"], df["_ingested_at"], df["_run_id"] = source, NOW, "fixture"
    return df


def write(df: pd.DataFrame, source: str) -> None:
    d = OUT / source
    d.mkdir(parents=True, exist_ok=True)
    lineage(df, source).to_parquet(d / "latest.parquet", index=False)
    print(f"{source:<22} {len(df):>6} rows")


def powders(n: int = 240) -> pd.DataFrame:
    types = {
        "whey protein isolate": (88, 1.0), "whey protein concentrate": (75, 4.0),
        "micellar casein": (78, 2.5), "pea protein isolate": (78, 1.0),
        "soy protein isolate": (85, 0.5), "brown rice protein": (75, 1.5),
        "egg white protein": (80, 2.0), "whey protein concentrate, pea protein, rice protein": (72, 3.0),
    }
    keys = list(types)
    rows = []
    for i in range(n):
        t = keys[i % len(keys)]
        prot, sugar = types[t]
        extra = []
        if i % 9 == 0:
            extra.append("glycine, taurine")          # amino-spiking pattern
        if i % 4 == 0:
            extra.append("sucralose")
        if i % 7 == 0:
            extra.append("sugar")
        labels = ["en:gluten-free"]
        if i % 6 == 0:
            labels.append("en:informed-sport")
        if "pea" in t or "rice" in t or "soy" in t:
            labels.append("en:vegan")
        rows.append({
            "code": f"990000{i:07d}",
            "product_name": f"Synthetic {t.split(',')[0].title()} {i}",
            # inconsistent spellings of the same brand, as in the real feed
            "brands": [f"FixtureBrand{i % 15}", f"fixturebrand{i % 15}", f" FIXTUREBRAND{i % 15} "][i % 3],
            "quantity": f"{[500, 900, 1000, 2270][i % 4]} g",
            "serving_size": "30 g", "serving_quantity": 30.0,
            "categories_tags": "en:dietary-supplements|en:protein-powders",
            "labels_tags": "|".join(labels), "countries_tags": "en:germany",
            "ingredients_text": ", ".join([t, "cocoa", "natural flavouring", *extra]),
            "ingredients_analysis_tags": "", "allergens_tags": "en:milk" if "whey" in t else "",
            "nutriscore_grade": None, "nova_group": 4, "image_front_url": None,
            "last_modified_t": 1735689600, "completeness": 0.7,
            "energy_kcal_100g": round(prot * 4.1 + 20, 1),
            "protein_g_100g": round(prot + rng.normal(0, 2.5), 1),
            "carbs_g_100g": round(max(0.5, 100 - prot - 8 + rng.normal(0, 2)), 1),
            "sugars_g_100g": round(max(0.0, sugar + (8 if "sugar" in extra else 0) + rng.normal(0, .5)), 1),
            "fat_g_100g": round(abs(rng.normal(3, 1.5)), 1), "sat_fat_g_100g": 1.0,
            "fiber_g_100g": 1.0, "salt_g_100g": 0.4,
            "protein_g_serving": None,
        })
    df = pd.DataFrame(rows)
    # Deliberately bad records, like the ones found in the real feed:
    df.loc[3, "protein_g_100g"] = 180.0               # impossible protein -> quarantined
    df.loc[5, "energy_kcal_100g"] = 1550.0            # kJ entered as kcal -> energy nulled
    df.loc[6, "quantity"] = "50000 g"                 # absurd package -> package size nulled
    df.loc[7, "serving_quantity"] = 450.0             # implausible serving -> serving nulled
    df.loc[8, ["protein_g_100g", "carbs_g_100g"]] = [85.0, 60.0]   # macros > 105 g -> quarantined
    df = pd.concat([df, df.iloc[[10]].assign(product_name="Older version")], ignore_index=True)  # duplicate
    return df


def prices(codes: list[str]) -> pd.DataFrame:
    rows = []
    for i, c in enumerate(codes[::2]):
        rows.append({"price_id": i, "product_code": c, "price": round(float(rng.uniform(18, 75)), 2),
                     "price_is_discounted": False, "price_per": "UNIT", "currency": "EUR",
                     "price_date": "2025-11-01", "country": "Deutschland"})
    return pd.DataFrame(rows)


def nhanes(n: int = 3000) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    seqn = np.arange(100000, 100000 + n)
    sex = rng.integers(1, 3, n)                         # 1 male, 2 female
    age = rng.integers(18, 60, n)
    height = np.where(sex == 1, rng.normal(176, 7, n), rng.normal(162, 6.5, n))
    bmi = np.clip(rng.lognormal(np.log(27), 0.18, n), 16, 55)
    weight = bmi * (height / 100) ** 2
    waist = np.clip(0.9 * bmi * 3.2 + np.where(sex == 1, 6, 0) + rng.normal(0, 5, n), 55, 180)
    bf = (1.2 * bmi + 0.23 * age - 10.8 * (sex == 1) - 5.4 + 0.08 * (waist - 90) + rng.normal(0, 3, n))
    bf = np.clip(bf, 5, 60)
    cycles = rng.choice(["2011-2012", "2013-2014", "2015-2016", "2017-2018"], n)
    demo = pd.DataFrame({"SEQN": seqn, "RIAGENDR": sex.astype(float), "RIDAGEYR": age.astype(float),
                         "RIDRETH3": rng.integers(1, 8, n).astype(float),
                         "WTMEC2YR": rng.uniform(5000, 90000, n), "cycle": cycles})
    bmx = pd.DataFrame({"SEQN": seqn, "BMXWT": weight.round(1), "BMXHT": height.round(1),
                        "BMXBMI": bmi.round(1), "BMXWAIST": waist.round(1),
                        "BMXHIP": (waist + rng.normal(10, 4, n)).round(1), "cycle": cycles})
    fat_g = weight * 1000 * bf / 100
    dxx = pd.DataFrame({"SEQN": seqn, "DXAEXSTS": np.where(rng.random(n) < .95, 1.0, 2.0),
                        "DXDTOPF": bf.round(1), "DXDTOFAT": fat_g.round(0),
                        "DXDTOLE": (weight * 1000 - fat_g - 2500).round(0), "DXDTOBMC": 2500.0,
                        "DXDTRPF": (bf + rng.normal(2, 2, n)).round(1), "cycle": cycles})
    return demo, bmx, dxx


def exercises() -> pd.DataFrame:
    base = [("Bench Press", "Chest", "Chest|Shoulders", "Triceps brachii", "Barbell"),
            ("Squat", "Legs", "Quadriceps femoris|Gluteus maximus", "Hamstrings", "Barbell"),
            ("Deadlift", "Back", "Erector spinae|Gluteus maximus", "Hamstrings", "Barbell"),
            ("Pull-up", "Back", "Latissimus dorsi", "Biceps brachii", "Pull-up bar"),
            ("Push-up", "Chest", "Chest", "Triceps brachii", "none (bodyweight exercise)"),
            ("Overhead Press", "Shoulders", "Shoulders", "Triceps brachii", "Barbell"),
            ("Romanian Deadlift", "Legs", "Hamstrings", "Gluteus maximus", "Dumbbell"),
            ("Plank", "Abs", "Rectus abdominis", "Obliquus externus abdominis", "none (bodyweight exercise)"),
            ("Lunges", "Legs", "Quadriceps femoris", "Gluteus maximus", "Dumbbell"),
            ("Bicep Curl", "Arms", "Biceps brachii", "Brachialis", "Dumbbell"),
            ("Rowing Machine", "Cardio", "Latissimus dorsi", "Quadriceps femoris", "Rowing machine"),
            ("Burpees", "Cardio", "Quadriceps femoris", "Chest", "none (bodyweight exercise)")]
    rows = [{"exercise_id": i + 1, "uuid": f"fixture-{i}", "name": n, "description": f"Synthetic {n}.",
             "category": c, "primary_muscles": p, "secondary_muscles": s, "equipment": e,
             "image_url": None, "license": "CC-BY-SA 4", "license_author": "fixture",
             "last_update": "2025-01-01"} for i, (n, c, p, s, e) in enumerate(base)]
    return pd.DataFrame(rows)


def foods() -> pd.DataFrame:
    base = [("Chicken, breast, meat only, cooked", 165, 31.0, 3.6, 0.0, 2.5, "Poultry Products"),
            ("Egg, whole, cooked, hard-boiled", 155, 12.6, 10.6, 1.1, 1.1, "Dairy and Egg Products"),
            ("Lentils, mature seeds, cooked", 116, 9.0, 0.4, 20.1, 0.65, "Legumes and Legume Products"),
            ("Tofu, firm", 144, 17.3, 8.7, 2.8, 1.3, "Legumes and Legume Products"),
            ("Greek yogurt, plain, nonfat", 59, 10.2, 0.4, 3.6, 1.0, "Dairy and Egg Products"),
            ("Salmon, Atlantic, cooked", 206, 22.1, 12.4, 0.0, 1.8, "Finfish and Shellfish Products"),
            ("Oats, rolled, dry", 379, 13.2, 6.5, 67.7, 1.0, "Cereal Grains and Pasta"),
            ("Almonds, raw", 579, 21.2, 49.9, 21.6, 1.5, "Nut and Seed Products"),
            ("Beef, ground, 90% lean, cooked", 217, 26.1, 11.7, 0.0, 2.1, "Beef Products"),
            ("Cottage cheese, lowfat", 81, 11.1, 2.3, 3.4, 1.1, "Dairy and Egg Products"),
            ("Chickpeas, cooked", 164, 8.9, 2.6, 27.4, 0.6, "Legumes and Legume Products"),
            ("Tuna, light, canned in water", 116, 25.5, 0.8, 0.0, 2.0, "Finfish and Shellfish Products"),
            ("Rice, white, cooked", 130, 2.7, 0.3, 28.2, 0.2, "Cereal Grains and Pasta"),
            ("Broccoli, raw", 34, 2.8, 0.4, 6.6, 0.13, "Vegetables and Vegetable Products"),
            ("Banana, raw", 89, 1.1, 0.3, 22.8, 0.07, "Fruits and Fruit Juices"),
            ("Tempeh", 192, 20.3, 10.8, 7.6, 1.4, "Legumes and Legume Products")]
    rows = [{"fdc_id": 9000 + i, "description": d, "data_type": "SR Legacy", "food_category": cat,
             "publication_date": "2019-04-01", "energy_kcal_100g": k, "protein_g_100g": p,
             "fat_g_100g": f, "carbs_g_100g": c, "fiber_g_100g": None, "sugars_g_100g": None,
             "leucine_g_100g": leu} for i, (d, k, p, f, c, leu, cat) in enumerate(base)]
    return pd.DataFrame(rows)


if __name__ == "__main__":
    p = powders()
    write(p, "off_protein_powders")
    write(prices(p["code"].tolist()), "off_prices")
    demo, bmx, dxx = nhanes()
    write(demo, "nhanes_demo")
    write(bmx, "nhanes_bmx")
    write(dxx, "nhanes_dxa")
    write(exercises(), "wger_exercises")
    write(foods(), "usda_foods")
