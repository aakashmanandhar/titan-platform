"""Open Prices (Open Food Facts project, ODbL): crowd-sourced shelf prices by barcode.

API: https://prices.openfoodfacts.org/api/docs . Coverage is partial; products without a price simply
get no cost-per-protein metric downstream (never an imputed one).
"""

from __future__ import annotations

from collections.abc import Iterable

import pandas as pd

from .http import RateLimitedSession

URL = "https://prices.openfoodfacts.org/api/v1/prices"
SCHEMA = {"price_id": "Int64", "product_code": "string", "price": "float64", "price_is_discounted": "boolean",
          "price_per": "string", "currency": "string", "price_date": "string", "country": "string"}


def flatten(item: dict) -> dict:
    loc = item.get("location") or {}
    return {
        "price_id": item.get("id"),
        "product_code": str(item.get("product_code")),
        "price": item.get("price"),
        "price_is_discounted": item.get("price_is_discounted"),
        "price_per": item.get("price_per"),
        "currency": item.get("currency"),
        "price_date": item.get("date"),
        "country": loc.get("osm_address_country"),
    }


def extract(session: RateLimitedSession, product_codes: Iterable[str], page_size: int = 50) -> pd.DataFrame:
    rows: list[dict] = []
    for code in product_codes:
        payload = session.get_json(URL, params={"product_code": code, "size": page_size,
                                                "order_by": "-date"})
        rows.extend(flatten(i) for i in payload.get("items", []))
    df = pd.DataFrame(rows)
    return df.drop_duplicates(subset=["price_id"]) if not df.empty else df
