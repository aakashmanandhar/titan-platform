"""Open Food Facts (ODbL): protein-powder products.

API docs: https://openfoodfacts.github.io/openfoodfacts-server/api/
Search API is limited to ~10 requests/minute, so we throttle to one call every 6.5 s.

Resumable: every page is checkpointed to disk as soon as it arrives. If the server fails part-way
(it is a shared, sometimes overloaded service), a re-run reuses the pages it already has and only
fetches the rest. Checkpoints older than CHECKPOINT_TTL_S are ignored so data stays fresh.
"""

from __future__ import annotations

import json
import time
from collections.abc import Iterator
from pathlib import Path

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


CHECKPOINT_TTL_S = 20 * 3600


def _cached(path: Path | None) -> dict | None:
    if path and path.exists() and time.time() - path.stat().st_mtime < CHECKPOINT_TTL_S:
        return json.loads(path.read_text())
    return None


def iter_pages(session: RateLimitedSession, page_size: int = 100, max_pages: int = 150,
               checkpoint_dir: Path | None = None) -> Iterator[list[dict]]:
    if checkpoint_dir:
        checkpoint_dir.mkdir(parents=True, exist_ok=True)
    for page in range(1, max_pages + 1):
        ckpt = checkpoint_dir / f"page_{page:04d}.json" if checkpoint_dir else None
        payload = _cached(ckpt)
        if payload is None:
            payload = session.get_json(
                SEARCH_URL,
                params={
                    "categories_tags": CATEGORY,
                    "fields": ",".join(FIELDS),
                    "page_size": page_size,
                    "page": page,
                    "sort_by": "code",          # stable order, so resumed pages line up
                },
            )
            if ckpt:
                tmp = ckpt.with_suffix(".tmp")
                tmp.write_text(json.dumps(payload))
                tmp.replace(ckpt)               # atomic: never a half-written checkpoint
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


def extract(session: RateLimitedSession, max_pages: int = 150, checkpoint_dir: Path | None = None) -> pd.DataFrame:
    rows: list[dict] = []
    for page in iter_pages(session, max_pages=max_pages, checkpoint_dir=checkpoint_dir):
        rows.extend(page)
    df = to_frame(rows)
    if checkpoint_dir and not df.empty:          # complete run: clear checkpoints for next time
        for f in checkpoint_dir.glob("page_*.json"):
            f.unlink()
    return df
