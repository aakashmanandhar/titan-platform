"""Bronze ingestion assets. One asset per source; each run lands an immutable Parquet snapshot."""


import pandas as pd
from dagster import (
    AssetCheckResult,
    AssetCheckSeverity,
    AssetExecutionContext,
    MaterializeResult,
    MetadataValue,
    asset,
    asset_check,
)

from ..config import get_settings
from ..extract import nhanes, open_food_facts, open_prices, usda, wger
from ..extract.http import RateLimitedSession
from ..resources import LakeResource

GROUP = "bronze"


def _session(min_interval_s: float, max_attempts: int = 5, max_backoff_s: float = 60.0) -> RateLimitedSession:
    return RateLimitedSession(get_settings().user_agent, min_interval_s=min_interval_s,
                              max_attempts=max_attempts, max_backoff_s=max_backoff_s)


def _land(context: AssetExecutionContext, lake: LakeResource, source: str,
          df: pd.DataFrame) -> MaterializeResult:
    if df.empty:
        raise ValueError(f"{source}: extract returned 0 rows; refusing to land an empty snapshot")
    info = lake.write_bronze(source, df, context.run_id)
    return MaterializeResult(metadata={
        "rows": info["rows"],
        "location": info["location"],
        "columns": MetadataValue.json(info["columns"]),
        "preview": MetadataValue.md(df.head(5).to_markdown(index=False)),
    })


@asset(group_name=GROUP, compute_kind="python",
       description="Protein-powder products from the Open Food Facts bulk export (ODbL).")
def bronze_off_protein_powders(context: AssetExecutionContext, lake: LakeResource):
    # Official bulk export: downloaded once (resumable, cached), then scanned locally with DuckDB.
    df = open_food_facts.extract(cache_dir=get_settings().lake_dir / "_downloads")
    return _land(context, lake, "off_protein_powders", df)


@asset(group_name=GROUP, compute_kind="duckdb", deps=[bronze_off_protein_powders],
       description="Shelf prices for the tracked powders from the Open Prices daily export (ODbL). Optional.")
def bronze_off_prices(context: AssetExecutionContext, lake: LakeResource):
    settings = get_settings()
    codes = pd.read_parquet(settings.lake_dir / "bronze" / "off_protein_powders" / "latest.parquet",
                            columns=["code"])["code"].dropna().astype(str).unique().tolist()
    try:
        df = open_prices.extract(codes, cache_dir=settings.lake_dir / "_downloads")
    except Exception as exc:  # optional source: never block the pipeline, cost metrics just stay null
        context.log.warning(f"Open Prices unavailable, landing an empty snapshot: {exc}")
        df = open_prices.empty_frame()
    if df.empty:
        context.log.warning("No prices matched the tracked powders; cost metrics will be null downstream")
    info = lake.write_bronze("off_prices", df, context.run_id)
    return MaterializeResult(metadata={"rows": info["rows"], "products_tracked": len(codes),
                                       "products_with_price": int(df["product_code"].nunique()),
                                       "location": info["location"]})


@asset(group_name=GROUP, compute_kind="python",
       description="NHANES DXA whole-body composition, 2011-2018 cycles (public domain).")
def bronze_nhanes_dxa(context: AssetExecutionContext, lake: LakeResource):
    return _land(context, lake, "nhanes_dxa", nhanes.extract_component(_session(1.0), "DXX"))


@asset(group_name=GROUP, compute_kind="python",
       description="NHANES body measures (height, weight, waist, hip).")
def bronze_nhanes_body_measures(context: AssetExecutionContext, lake: LakeResource):
    return _land(context, lake, "nhanes_bmx", nhanes.extract_component(_session(1.0), "BMX"))


@asset(group_name=GROUP, compute_kind="python",
       description="NHANES demographics (age, sex, exam weight).")
def bronze_nhanes_demographics(context: AssetExecutionContext, lake: LakeResource):
    return _land(context, lake, "nhanes_demo", nhanes.extract_component(_session(1.0), "DEMO"))


@asset(group_name=GROUP, compute_kind="python",
       description="Exercise library from wger (CC-BY-SA).")
def bronze_wger_exercises(context: AssetExecutionContext, lake: LakeResource):
    return _land(context, lake, "wger_exercises", wger.extract(_session(0.5)))


@asset(group_name=GROUP, compute_kind="python",
       description="USDA FoodData Central Foundation + SR Legacy foods (public domain).")
def bronze_usda_foods(context: AssetExecutionContext, lake: LakeResource):
    df = usda.extract(_session(1.0), get_settings().usda_api_key)
    return _land(context, lake, "usda_foods", df)


BRONZE_ASSETS = [
    bronze_off_protein_powders,
    bronze_off_prices,
    bronze_nhanes_dxa,
    bronze_nhanes_body_measures,
    bronze_nhanes_demographics,
    bronze_wger_exercises,
    bronze_usda_foods,
]


# --- Asset checks: fail fast on volume collapse, before dbt runs -------------------------------
def _latest_rows(source: str) -> int:
    path = get_settings().lake_dir / "bronze" / source / "latest.parquet"
    return len(pd.read_parquet(path, columns=["_source"])) if path.exists() else 0


def _min_rows_check(source: str, minimum: int) -> AssetCheckResult:
    rows = _latest_rows(source)
    return AssetCheckResult(
        passed=rows >= minimum,
        severity=AssetCheckSeverity.ERROR,
        metadata={"rows": rows, "minimum": minimum},
    )


@asset_check(asset=bronze_off_protein_powders, blocking=True)
def off_min_rows():
    return _min_rows_check("off_protein_powders", 200)


@asset_check(asset=bronze_nhanes_dxa, blocking=True)
def nhanes_dxa_min_rows():
    return _min_rows_check("nhanes_dxa", 10_000)


@asset_check(asset=bronze_wger_exercises, blocking=True)
def wger_min_rows():
    return _min_rows_check("wger_exercises", 300)


@asset_check(asset=bronze_usda_foods, blocking=True)
def usda_min_rows():
    return _min_rows_check("usda_foods", 1_000)


BRONZE_CHECKS = [off_min_rows, nhanes_dxa_min_rows, wger_min_rows, usda_min_rows]
