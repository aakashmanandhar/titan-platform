"""Deterministic tools the coach (and the MCP server) can call, so numbers come from code, not
from the language model's memory."""

from __future__ import annotations

import json
import os
import sys
from functools import lru_cache
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "ml"))

from titan_ml import energy_balance as eb  # noqa: E402

SNAPSHOT_DIR = Path(os.getenv("TITAN_SNAPSHOT_DIR", REPO_ROOT / "web" / "public" / "data"))
SERVING_DIR = Path(os.getenv("TITAN_SERVING_DIR", REPO_ROOT / "data" / "serving"))  # server-only files


@lru_cache(maxsize=8)
def _snapshot(name: str) -> list | dict:
    return json.loads((SNAPSHOT_DIR / name).read_text())


def _serving(name: str) -> list | dict:
    return json.loads((SERVING_DIR / name).read_text())


def calculate_targets(sex: str, age: int, height_cm: float, weight_kg: float, body_fat_pct: float,
                      activity: str = "light", goal: str = "fat_loss", weeks: int = 12) -> dict:
    """Daily calorie and protein targets plus a week-by-week body-composition projection.

    Args:
        sex: "male" or "female".
        age: age in years (18-80).
        height_cm: height in centimetres.
        weight_kg: body weight in kilograms.
        body_fat_pct: estimated body-fat percentage.
        activity: one of sedentary, light, moderate, very.
        goal: one of fat_loss, recomposition, muscle_gain, maintenance.
        weeks: projection length in weeks (1-52).
    """
    if not 18 <= int(age) <= 80:
        return {"error": "Plans are only generated for adults aged 18-80."}
    p = eb.Person(sex, int(age), float(height_cm), float(weight_kg), float(body_fat_pct), activity)
    plan = eb.plan_calories(p, goal)
    proj = eb.project(p, plan["daily_kcal"], weeks=max(1, min(int(weeks), 52)))
    return {**plan, "goal": goal, "start": proj[0], "end": proj[-1],
            "method": "Mifflin-St Jeor + Hall (2011) energy-balance model; estimates, not guarantees."}


def search_powders(query: str = "", vegan_only: bool = False, certified_only: bool = False,
                   max_cost_per_25g_eur: float | None = None, limit: int = 5) -> list[dict]:
    """Search Titan's protein-powder scorecard.

    Args:
        query: free text matched against product name, brand and protein type.
        vegan_only: only vegan products.
        certified_only: only products with a verified or label-claimed third-party certification.
        max_cost_per_25g_eur: optional price ceiling per 25 g of protein.
        limit: maximum results (1-20).
    """
    q = query.lower().strip()
    rows = []
    for p in _serving("powders_full.json"):
        text = f"{p.get('product_name', '')} {p.get('brand', '')} {p.get('protein_type', '')}".lower()
        if q and not all(tok in text for tok in q.split()):
            continue
        if vegan_only and not p.get("is_vegan"):
            continue
        if certified_only and p.get("certification_status") == "none":
            continue
        cost = p.get("cost_per_25g_protein_eur")
        if max_cost_per_25g_eur is not None and (cost is None or cost > max_cost_per_25g_eur):
            continue
        rows.append({k: p.get(k) for k in ("product_code", "product_name", "brand", "protein_type",
                                           "titan_score", "protein_g_100g", "sugars_g_100g",
                                           "cost_per_25g_protein_eur", "certification_status",
                                           "certification_program", "flag_amino_spiking")})
    return sorted(rows, key=lambda r: -r["titan_score"])[:max(1, min(int(limit), 20))]


def check_certification(product_code: str) -> dict:
    """Certification status of one product and how to verify the lot.

    Args:
        product_code: the product barcode.
    """
    p = next((x for x in _serving("powders_full.json") if x["product_code"] == str(product_code)), None)
    if not p:
        return {"error": f"Product {product_code} is not in Titan's dataset."}
    programs = {c["program_code"]: c for c in _snapshot("certifications.json")}
    prog = programs.get(p.get("certification_program") or "")
    return {
        "product": p["product_name"], "brand": p.get("brand"), "status": p["certification_status"],
        "program": prog["program_name"] if prog else None,
        "verify_lot_at": prog["lot_lookup_url"] if prog else None,
        "note": {"verified": "Checked against the programme's public directory.",
                 "label_claimed": "Claimed on the label (Open Food Facts); not independently verified.",
                 "none": "No third-party sport certification found."}[p["certification_status"]],
    }


def protein_food_sources(origin: str | None = None, limit: int = 8) -> list[dict]:
    """Whole foods ranked by protein per 100 kcal (USDA FoodData Central).

    Args:
        origin: optional "plant", "animal" or "mixed" (prepared foods).
        limit: maximum results (1-30).
    """
    rows = [f for f in _snapshot("foods.json") if origin in (None, f.get("origin"))]
    keys = ("food_name", "protein_g_100g", "energy_kcal_100g", "protein_g_per_100kcal", "origin", "food_group")
    return [{k: f.get(k) for k in keys} for f in rows[: max(1, min(limit, 30))]]
