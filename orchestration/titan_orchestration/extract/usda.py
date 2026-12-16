"""USDA FoodData Central (public domain): Foundation + SR Legacy foods with key nutrients.

API guide: https://fdc.nal.usda.gov/api-guide  (free API key; DEMO_KEY is heavily rate limited)
"""

from __future__ import annotations

import pandas as pd

from .http import RateLimitedSession

URL = "https://api.nal.usda.gov/fdc/v1/foods/list"
DATA_TYPES = ["Foundation", "SR Legacy"]

# nutrient number -> column (per 100 g)
NUTRIENTS = {
    "208": "energy_kcal_100g",
    "203": "protein_g_100g",
    "204": "fat_g_100g",
    "205": "carbs_g_100g",
    "291": "fiber_g_100g",
    "269": "sugars_g_100g",
    "504": "leucine_g_100g",
}


def flatten(food: dict) -> dict:
    row = {
        "fdc_id": food.get("fdcId"),
        "description": food.get("description"),
        "data_type": food.get("dataType"),
        "food_category": food.get("foodCategory"),
        "publication_date": food.get("publicationDate"),
    }
    for col in NUTRIENTS.values():
        row[col] = None
    for n in food.get("foodNutrients", []):
        col = NUTRIENTS.get(str(n.get("number") or n.get("nutrientNumber") or ""))
        if col:
            row[col] = n.get("amount", n.get("value"))
    return row


def extract(session: RateLimitedSession, api_key: str, page_size: int = 200,
            max_pages: int = 50) -> pd.DataFrame:
    rows: list[dict] = []
    for data_type in DATA_TYPES:
        for page in range(1, max_pages + 1):
            foods = session.get_json(URL, params={
                "api_key": api_key, "dataType": data_type,
                "pageSize": page_size, "pageNumber": page,
            })
            if not foods:
                break
            rows.extend(flatten(f) for f in foods)
    return pd.DataFrame(rows).drop_duplicates(subset=["fdc_id"])
