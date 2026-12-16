"""Open Food Facts (ODbL): protein-powder products.

API docs: https://openfoodfacts.github.io/openfoodfacts-server/api/
Search API is limited to ~10 requests/minute, so we throttle to one call every 6.5 s.
"""

from __future__ import annotations

from collections.abc import Iterator

import pandas as pd

from .http import RateLimitedSession

SEARCH_URL = "https://world.openfoodfacts.org/api/v2/search"
CATEGORY = "en:protein-powders"
FIELDS = [
    "code", "product_name", "brands", "quantity", "serving_size", "serving_quantity",
    "categories_tags", "labels_tags", "countries_tags", "ingredients_text",
    "ingredients_analysis_tags", "allergens_tags", "nutriscore_grade", "nova_group",
    "image_front_url", "last_modified_t", "nutriments", "completeness",
]
NUTRIENTS = {
    "energy-kcal_100g": "energy_kcal_100g",
    "proteins_100g": "protein_g_100g",
    "carbohydrates_100g": "carbs_g_100g",
    "sugars_100g": "sugars_g_100g",
    "fat_100g": "fat_g_100g",
    "saturated-fat_100g": "sat_fat_g_100g",
    "fiber_100g": "fiber_g_100g",
    "salt_100g": "salt_g_100g",
    "proteins_serving": "protein_g_serving",
}


def iter_pages(session: RateLimitedSession, page_size: int = 100, max_pages: int = 60) -> Iterator[list[dict]]:
    for page in range(1, max_pages + 1):
        payload = session.get_json(
            SEARCH_URL,
            params={
                "categories_tags": CATEGORY,
                "fields": ",".join(FIELDS),
                "page_size": page_size,
                "page": page,
                "sort_by": "last_modified_t",
            },
        )
        products = payload.get("products", [])
        if not products:
            return
        yield products
        if page * page_size >= int(payload.get("count", 0)):
            return


def flatten_product(p: dict) -> dict:
    nutr = p.get("nutriments") or {}
    row = {k: p.get(k) for k in FIELDS if k != "nutriments"}
    for src, dst in NUTRIENTS.items():
        row[dst] = nutr.get(src)
    for list_col in ("categories_tags", "labels_tags", "countries_tags",
                     "ingredients_analysis_tags", "allergens_tags"):
        val = row.get(list_col)
        row[list_col] = "|".join(val) if isinstance(val, list) else val
    return row


def to_frame(products: list[dict]) -> pd.DataFrame:
    df = pd.DataFrame([flatten_product(p) for p in products])
    if df.empty:
        return df
    df = df.drop_duplicates(subset=["code"], keep="first")
    df["code"] = df["code"].astype(str)
    return df


def extract(session: RateLimitedSession, max_pages: int = 60) -> pd.DataFrame:
    rows: list[dict] = []
    for page in iter_pages(session, max_pages=max_pages):
        rows.extend(page)
    return to_frame(rows)
