"""Export gold tables + ML outputs as static JSON snapshots served to the web app.

The site never queries the lakehouse directly: snapshots are versioned, cacheable, and contain no
personal data. Each file is validated (non-empty, expected keys) before it replaces the old one.
"""

from __future__ import annotations

import json
import math
import os
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from . import powder_neighbors
from .data import ARTIFACT_DIR, REPO_ROOT, read_gold

OUT_DIR = Path(os.getenv("TITAN_SNAPSHOT_DIR", REPO_ROOT / "web" / "public" / "data"))

POWDER_COLS = [
    "product_code", "product_name", "brand", "protein_type", "image_front_url", "package_g", "serving_g",
    "energy_kcal_100g", "protein_g_100g", "carbs_g_100g", "sugars_g_100g", "fat_g_100g",
    "protein_g_per_serving", "kcal_per_25g_protein", "price_eur", "cost_per_25g_protein_eur", "is_vegan",
    "quality_index", "certification_status", "certification_program", "flag_amino_spiking",
    "flag_added_sugar", "flag_artificial_sweetener", "flag_thickeners", "score_protein_density",
    "score_protein_quality", "score_low_sugar", "score_certification", "titan_score",
]


def _clean(v):
    if isinstance(v, float) and math.isnan(v):
        return None
    if hasattr(v, "isoformat"):
        return v.isoformat()
    if hasattr(v, "item"):
        return v.item()
    return v


def _records(df: pd.DataFrame) -> list[dict]:
    return [{k: _clean(v) for k, v in r.items()} for r in df.to_dict(orient="records")]


def _write(name: str, payload, required_keys: set[str] | None = None) -> int:
    rows = payload if isinstance(payload, list) else payload.get("items", [payload])
    if not rows:
        raise ValueError(f"snapshot {name} is empty; refusing to publish")
    if required_keys and isinstance(rows[0], dict) and not required_keys <= rows[0].keys():
        raise ValueError(f"snapshot {name} missing keys {required_keys - rows[0].keys()}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tmp = OUT_DIR / f".{name}.tmp"
    tmp.write_text(json.dumps(payload, separators=(",", ":"), default=str))
    tmp.replace(OUT_DIR / name)                      # atomic swap
    return len(rows)


def run() -> dict:
    counts: dict[str, int] = {}
    powders = read_gold("fct_protein_powders")
    neighbours = powder_neighbors.build(powders)
    p = powders[POWDER_COLS].sort_values("titan_score", ascending=False)
    items = _records(p)
    for it in items:
        it["alternatives"] = neighbours.get(it["product_code"], [])
    counts["powders.json"] = _write("powders.json", items, {"product_code", "titan_score"})
    counts["market.json"] = _write("market.json", _records(read_gold("agg_powder_market")))
    counts["protein_types.json"] = _write("protein_types.json", _records(read_gold("dim_protein_type")))
    counts["certifications.json"] = _write("certifications.json",
                                           _records(read_gold("dim_certification_program")))
    foods = read_gold("fct_food_protein_sources").sort_values("protein_g_per_100kcal", ascending=False)
    counts["foods.json"] = _write("foods.json", _records(foods))
    ex = read_gold("dim_exercise").drop(columns=["description"], errors="ignore")
    counts["exercises.json"] = _write("exercises.json", _records(ex))
    flags = read_gold("ingredient_flags", schema="silver")[["flag_code", "severity", "explanation"]]
    counts["ingredient_flags.json"] = _write("ingredient_flags.json", _records(flags))

    for artifact in ("phenotypes.json", "body_fat_model_card.json"):
        src = ARTIFACT_DIR / artifact
        if src.exists():
            counts[artifact] = _write(artifact, json.loads(src.read_text()))

    meta = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "engine": os.getenv("TITAN_ENGINE", "duckdb"),
        "files": counts,
        "sources": ["Open Food Facts (ODbL)", "Open Prices (ODbL)", "CDC NHANES 2011-2018",
                    "wger (CC-BY-SA)", "USDA FoodData Central"],
    }
    _write("meta.json", meta)
    return meta
