# Orchestration (Dagster)

Software-defined assets for every Titan dataset. Bronze assets land immutable Parquet snapshots
(with `_source`, `_ingested_at`, `_run_id` lineage columns), blocking asset checks stop a run when a
source suddenly returns too few rows, and dbt models are loaded as downstream assets.

```bash
pip install -e "orchestration[dev]"
cp .env.example .env            # TITAN_ENGINE=duckdb for local, databricks for the lakehouse
dagster dev -m titan_orchestration.definitions
```

| Asset | Source | Licence |
|---|---|---|
| `bronze_off_protein_powders` | Open Food Facts daily CSV export (single resumable download, cached), scanned with DuckDB; optional Hugging Face Parquet with `HF_TOKEN` | ODbL |
| `bronze_nhanes_dxa` / `_body_measures` / `_demographics` | CDC NHANES 2011-2018 | Public domain |
| `bronze_wger_exercises` | wger exerciseinfo API | CC-BY-SA |
| `bronze_usda_foods` | USDA FoodData Central (Foundation + SR Legacy) | Public domain |

Extract logic lives in `titan_orchestration/extract/` as pure functions with no Dagster imports, so
it is unit-tested offline (`tests/unit/test_extract_parsers.py`).
