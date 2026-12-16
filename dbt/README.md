# dbt: silver & gold layers

One project, two engines:

| Target | Engine | Used for |
|---|---|---|
| `local` | DuckDB over the bronze Parquet landing zone | laptop development, CI on every PR (no credentials) |
| `dev` / `prod` | Databricks SQL warehouse, catalogs `titan_dev` / `titan` | the lakehouse |

```bash
cd dbt
dbt deps
TITAN_LAKE_DIR=../tests/fixtures/lake dbt build --profiles-dir .     # CI-style run on synthetic fixtures
TITAN_DBT_TARGET=dev dbt build --profiles-dir .                        # Databricks dev
```

## Layers
- **silver (`staging/`)**: typed, deduplicated, range-checked. Contracts enforced on the key models.
- **gold (`marts/core/`)**: star schema: `fct_protein_powders` (Titan Score), `dim_brand`,
  `dim_protein_type`, `dim_certification_program`, `fct_food_protein_sources`, `dim_exercise`,
  `bridge_exercise_muscle`, `agg_powder_market`.
- **gold ML (`marts/ml/`)**: `ml_body_composition_training` feature table.
- **snapshots**: SCD2 history of the curated certification registry.

## Data quality
- Built-in + custom generic tests (`in_range`, `min_row_count`, `macros_sum_plausible`), contracts,
  relationships, accepted values.
- Elementary anomaly detection (volume, schema changes, column anomalies) on lakehouse targets,
  with `edr report` published as the observability page.

## Certification registry
`seeds/certification_registry.csv` lists certifications checked by hand on the programmes' public
directories. Each row needs a `source_url` and `verified_on` date. Label claims from Open Food Facts
are shown as "label claimed", never as verified.
