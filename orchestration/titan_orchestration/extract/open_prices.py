"""Open Prices (Open Food Facts project, ODbL): crowd-sourced shelf prices.

Source: the daily Parquet export of the whole Open Prices database (a few MB), downloaded as one
file and filtered locally with DuckDB to the powders Titan tracks. This replaces per-barcode API
calls, which Open Prices rate-limits (HTTP 429) and which are discouraged when an export exists.

Coverage is partial: products without a price get no cost-per-protein metric downstream, never an
imputed one. Columns are mapped from the file's real schema with an allow-list, so a renamed or
missing optional column becomes null instead of breaking the run.
"""

from __future__ import annotations

import os
from pathlib import Path

import duckdb
import pandas as pd

from .open_food_facts import download

EXPORT_URL = os.getenv(
    "TITAN_OPEN_PRICES_URL",
    "https://huggingface.co/datasets/openfoodfacts/open-prices/resolve/main/prices.parquet",
)

SCHEMA = {"price_id": "Int64", "product_code": "string", "price": "float64", "price_is_discounted": "boolean",
          "price_per": "string", "currency": "string", "price_date": "string", "country": "string"}

# output column -> candidate source columns, first match wins
SOURCE_COLUMNS = {
    "price_id": ["id"],
    "product_code": ["product_code"],
    "price": ["price"],
    "price_is_discounted": ["price_is_discounted"],
    "price_per": ["price_per"],
    "currency": ["currency"],
    "price_date": ["date"],
    "country": ["location_osm_address_country", "location_osm_address_country_code"],
}


def empty_frame() -> pd.DataFrame:
    return pd.DataFrame({c: pd.Series(dtype=t) for c, t in SCHEMA.items()})


def extract_from_file(path: str, product_codes: list[str]) -> pd.DataFrame:
    con = duckdb.connect()
    try:
        con.execute("SET enable_progress_bar = false")
        available = {r[0] for r in con.execute("DESCRIBE SELECT * FROM read_parquet($1)", [path]).fetchall()}
        if not {"product_code", "price"} <= available:
            raise ValueError(f"Open Prices export is missing required columns, found: {sorted(available)}")
        select = []
        for out, candidates in SOURCE_COLUMNS.items():
            src = next((c for c in candidates if c in available), None)
            select.append(f'CAST("{src}" AS VARCHAR) AS {out}' if src else f"NULL AS {out}")
        con.register("wanted", pd.DataFrame({"code": [str(c) for c in product_codes]}))
        query = (f"SELECT {', '.join(select)} FROM read_parquet($1) p "  # noqa: S608 - allow-listed columns
                 "JOIN wanted w ON CAST(p.product_code AS VARCHAR) = w.code")
        df = con.execute(query, [path]).df()
    finally:
        con.close()
    if df.empty:
        return empty_frame()
    out = pd.DataFrame({
        "price_id": pd.to_numeric(df["price_id"], errors="coerce").astype("Int64"),
        "product_code": df["product_code"].astype("string"),
        "price": pd.to_numeric(df["price"], errors="coerce"),
        "price_is_discounted": df["price_is_discounted"].map(
            {"true": True, "false": False, "True": True, "False": False}).astype("boolean"),
        "price_per": df["price_per"].astype("string"),
        "currency": df["currency"].astype("string"),
        "price_date": df["price_date"].astype("string"),
        "country": df["country"].astype("string"),
    })
    return out.drop_duplicates(subset=["price_id"]).reset_index(drop=True)


def extract(product_codes: list[str], cache_dir: Path, source: str = EXPORT_URL) -> pd.DataFrame:
    if source.startswith(("http://", "https://")):
        source = str(download(source, cache_dir / "open_prices.parquet",
                              max_age_hours=float(os.getenv("TITAN_OFF_CACHE_HOURS", "20"))))
    return extract_from_file(source, product_codes)
