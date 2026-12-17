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

# Public snapshots: served to browsers as static files from web/public/data.
OUT_DIR = Path(os.getenv("TITAN_SNAPSHOT_DIR", REPO_ROOT / "web" / "public" / "data"))
# Server-only files: read by the API, the coach and the MCP server, never published with the web app.
SERVING_DIR = Path(os.getenv("TITAN_SERVING_DIR", REPO_ROOT / "data" / "serving"))
SERVER_ONLY = {"powders_full.json"}

SHARDS = 64

# Columns the list/search screen needs; everything else is loaded per product from a shard.
INDEX_COLS = [
    "product_code", "product_name", "brand", "protein_type", "titan_score", "cost_per_25g_protein_eur",
    "protein_g_100g", "is_vegan", "certification_status", "flag_amino_spiking", "score_protein_density",
    "score_protein_quality", "score_low_sugar", "score_certification", "img",
]
OFF_IMAGE_BASE = "https://images.openfoodfacts.org/images/products/"
FOOD_COLS = ["fdc_id", "food_name", "food_group", "energy_kcal_100g", "protein_g_100g", "fat_g_100g",
             "carbs_g_100g", "protein_g_per_100kcal", "origin", "is_meal_friendly"]
EXERCISE_COLS = ["exercise_id", "exercise_name", "category", "equipment", "primary_muscles", "secondary_muscles",
                 "is_bodyweight", "is_cardio"]


def image_key(url: str | None) -> str | None:
    """Compact image reference for the index: the path between the Open Food Facts base and the size
    suffix (e.g. '301/762/042/2003/front_en.12'); the app rebuilds the URL at the size it needs."""
    if not url or not url.startswith(OFF_IMAGE_BASE):
        return None
    key = url[len(OFF_IMAGE_BASE):]
    for suffix in (".400.jpg", ".200.jpg", ".100.jpg", ".full.jpg", ".jpg"):
        if key.endswith(suffix):
            return key[: -len(suffix)]
    return None

POWDER_COLS = [
    "product_code", "product_name", "brand", "protein_type", "protein_type_source", "image_front_url",
    "package_g", "serving_g",
    "energy_kcal_100g", "protein_g_100g", "carbs_g_100g", "sugars_g_100g", "fat_g_100g",
    "protein_g_per_serving", "kcal_per_25g_protein", "price_eur", "cost_per_25g_protein_eur", "is_vegan",
    "quality_index", "certification_status", "certification_program", "flag_amino_spiking",
    "flag_added_sugar", "flag_artificial_sweetener", "flag_thickeners", "score_protein_density",
    "score_protein_quality", "score_low_sugar", "score_certification", "titan_score",
]


def shard_of(code: str) -> str:
    """Deterministic shard for a barcode (32-bit FNV-1a); src/lib/data.ts implements the same function."""
    h = 0x811C9DC5
    for ch in code:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{(h ^ (h >> 16)) % SHARDS:02d}"           # fold high bits in: low bits mix poorly on barcodes


def _clean(v):
    if isinstance(v, float):
        return None if math.isnan(v) else round(v, 2)
    if hasattr(v, "isoformat"):
        return v.isoformat()
    if hasattr(v, "item"):
        return v.item()
    return v


def _records(df: pd.DataFrame) -> list[dict]:
    return [{k: _clean(v) for k, v in r.items()} for r in df.to_dict(orient="records")]


def _write(name: str, payload, required_keys: set[str] | None = None, allow_empty: bool = False) -> int:
    rows = payload if isinstance(payload, list) else payload.get("items", [payload])
    if not rows and not allow_empty:
        raise ValueError(f"snapshot {name} is empty; refusing to publish")
    if required_keys and isinstance(rows[0], dict) and not required_keys <= rows[0].keys():
        raise ValueError(f"snapshot {name} missing keys {required_keys - rows[0].keys()}")
    out = SERVING_DIR if name in SERVER_ONLY else OUT_DIR
    out.mkdir(parents=True, exist_ok=True)
    tmp = out / f"{name}.tmp"
    tmp.write_text(json.dumps(payload, separators=(",", ":"), default=str))
    tmp.replace(out / name)                          # atomic swap
    if name in SERVER_ONLY:
        (OUT_DIR / name).unlink(missing_ok=True)     # remove any copy left in the public folder by older runs
    return len(rows)


def run() -> dict:
    counts: dict[str, int] = {}
    powders = read_gold("fct_protein_powders")
    neighbours = powder_neighbors.build(powders)
    p = powders[POWDER_COLS].sort_values("titan_score", ascending=False)
    items = _records(p)
    for it in items:
        it["alternatives"] = neighbours.get(it["product_code"], [])

    # 1) compact index for list + search: column names once, rows as arrays
    for it in items:
        it["img"] = image_key(it.get("image_front_url"))
    index_rows = [[it[c] for c in INDEX_COLS] for it in items]
    counts["powders_index.json"] = _write("powders_index.json", {"columns": INDEX_COLS, "items": index_rows})
    # 2) per-product detail, sharded so opening a product downloads one small file
    shards: dict[str, list] = {}
    for it in items:
        shards.setdefault(shard_of(it["product_code"]), []).append(it)
    OUT_DIR.joinpath("powders").mkdir(parents=True, exist_ok=True)
    for key in (f"{i:02d}" for i in range(SHARDS)):
        _write(f"powders/{key}.json", shards.get(key, []), allow_empty=True)
    counts["powders/*.json"] = len(items)
    # 3) full file for server-side consumers (coach tools, MCP server); never fetched by the app
    counts["powders_full.json"] = _write("powders_full.json", items, {"product_code", "titan_score"})

    counts["market.json"] = _write("market.json", _records(read_gold("agg_powder_market")))
    counts["protein_types.json"] = _write("protein_types.json", _records(read_gold("dim_protein_type")))
    counts["certifications.json"] = _write("certifications.json",
                                           _records(read_gold("dim_certification_program")))
    foods = read_gold("fct_food_protein_sources")
    foods = foods[foods["protein_g_100g"] >= 8].sort_values("protein_g_per_100kcal", ascending=False)
    counts["foods.json"] = _write("foods.json", _records(foods[FOOD_COLS]))
    counts["exercises.json"] = _write("exercises.json", _records(read_gold("dim_exercise")[EXERCISE_COLS]))
    flags = read_gold("ingredient_flags", schema="silver")[["flag_code", "severity", "explanation"]]
    counts["ingredient_flags.json"] = _write("ingredient_flags.json", _records(flags))

    kcal = powders["kcal_per_25g_protein"].dropna()
    dq = _records(read_gold("dq_off_quality_summary", schema="silver"))[0]
    stats = {
        "powders": len(powders),
        "powders_with_price": int(powders["cost_per_25g_protein_eur"].notna().sum()),
        "median_kcal_per_25g_protein": None if kcal.empty else round(float(kcal.median()), 1),
        "protein_type_source": {k: int(v) for k, v in powders["protein_type_source"].value_counts().items()},
        "powder_feed_quality": dq,
    }
    counts["stats.json"] = _write("stats.json", stats)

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
