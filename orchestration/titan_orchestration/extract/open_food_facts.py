"""Open Food Facts (ODbL): protein-powder products from the official bulk export.

Why the bulk export and not the search API: Open Food Facts asks clients that need more than a few
hundred products to use its data dumps, and the search API is limited (~10 requests/minute and
anonymous paging stops at 1,000 results). The daily dump is published as Parquet on Hugging Face
(https://huggingface.co/datasets/openfoodfacts/product-database). DuckDB reads it straight over HTTP
and pushes the category filter and column selection down into the scan, so only the needed columns
and row groups are transferred, not the whole multi-GB file.

The output keeps the flat, one-row-per-barcode shape the silver models expect.
"""

from __future__ import annotations

import os

import duckdb
import pandas as pd

EXPORT_URL = os.getenv("TITAN_OFF_EXPORT_URL", "hf://datasets/openfoodfacts/product-database/food.parquet")
CATEGORY = "en:protein-powders"
IMAGE_BASE = "https://images.openfoodfacts.org/images/products"

# Open Food Facts nutrient name -> output column (per 100 g unless noted)
NUTRIENTS = {
    "energy-kcal": "energy_kcal_100g",
    "proteins": "protein_g_100g",
    "carbohydrates": "carbs_g_100g",
    "sugars": "sugars_g_100g",
    "fat": "fat_g_100g",
    "saturated-fat": "sat_fat_g_100g",
    "fiber": "fiber_g_100g",
    "salt": "salt_g_100g",
}

TAG_COLUMNS = ["categories_tags", "labels_tags", "countries_tags", "ingredients_analysis_tags", "allergens_tags"]


def _localized(col: str) -> str:
    """Pick the English text, else the product's main language, else the first one available."""
    return (
        f"coalesce(list_filter({col}, lambda x: x.lang = 'en')[1].text, "
        f"list_filter({col}, lambda x: x.lang = 'main')[1].text, {col}[1].text)"
    )


def _nutrient(name: str, field: str = '"100g"') -> str:
    return f"list_filter(nutriments, lambda n: n.name = '{name}')[1].{field}"


def build_query(limit: int | None = None) -> str:
    """SQL text built only from module constants; the source path is bound as parameter $1."""
    nutrients = ",\n        ".join(f"{_nutrient(k)} AS {v}" for k, v in NUTRIENTS.items())
    tags = ",\n        ".join(f"array_to_string({c}, '|') AS {c}" for c in TAG_COLUMNS)
    return f"""
    SELECT
        code,
        {_localized('product_name')} AS product_name,
        brands,
        quantity,
        serving_size,
        try_cast(serving_quantity AS DOUBLE) AS serving_quantity,
        {tags},
        {_localized('ingredients_text')} AS ingredients_text,
        nutriscore_grade,
        nova_group,
        last_modified_t,
        completeness,
        list_filter(images, lambda i: i.key LIKE 'front%')[1].key AS front_image_key,
        list_filter(images, lambda i: i.key LIKE 'front%')[1].rev AS front_image_rev,
        {nutrients},
        {_nutrient('proteins', 'serving')} AS protein_g_serving
    FROM read_parquet($1)
    WHERE list_contains(categories_tags, '{CATEGORY}')
      AND code IS NOT NULL AND code <> ''
    {f'LIMIT {int(limit)}' if limit else ''}
    """  # noqa: S608 - only module constants are interpolated; the source path is a bound parameter


def image_folder(code: str) -> str:
    """Open Food Facts image path: barcodes with 9+ digits are split 3/3/3/rest."""
    return f"{code[:3]}/{code[3:6]}/{code[6:9]}/{code[9:]}" if len(code) > 8 else code


def front_image_url(code: str, key: str | None, rev) -> str | None:
    if not key or rev is None or pd.isna(rev):
        return None
    return f"{IMAGE_BASE}/{image_folder(code)}/{key}.{int(rev)}.400.jpg"


def extract(source: str = EXPORT_URL, limit: int | None = None) -> pd.DataFrame:
    con = duckdb.connect()
    try:
        con.execute("SET enable_progress_bar = false")
        df = con.execute(build_query(limit), [source]).df()
    finally:
        con.close()
    if df.empty:
        return df
    df["code"] = df["code"].astype(str)
    df["image_front_url"] = [front_image_url(c, k, r) for c, k, r in
                             zip(df["code"], df["front_image_key"], df["front_image_rev"], strict=True)]
    df = df.drop(columns=["front_image_key", "front_image_rev"])
    # the export can contain the same barcode more than once; keep the most recently edited record
    return df.sort_values("last_modified_t", ascending=False).drop_duplicates("code").reset_index(drop=True)
