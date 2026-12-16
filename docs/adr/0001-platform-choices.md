# ADR 0001: Core platform choices

Status: accepted · 2026-12-16

## Context
Titan is a public portfolio platform that must show production-grade AI data engineering on a
zero-to-low budget, running next to two other platforms (Aurora, Odyssey) on one small VPS.

## Decisions
| Area | Choice | Why | Rejected |
|---|---|---|---|
| Compute/storage | Databricks Free Edition, Delta + Unity Catalog | Permanent free tier, governance built in | Snowflake (30-day trial only) |
| Local/CI engine | DuckDB via the same dbt project | CI runs on every PR without cloud credentials | Mocking warehouses |
| Transform | dbt (dbt-databricks / dbt-duckdb) | Tests, contracts, snapshots, docs | Hand-written SQL jobs |
| Orchestration | Dagster (software-defined assets) | Asset lineage, native dbt integration | Lakeflow Jobs, Airflow (already in portfolio) |
| Observability | dbt tests + Elementary | Anomaly/freshness/schema-change detection, shareable report | Great Expectations (heavier) |
| CI/CD | GitHub Actions | Free for public repos, OIDC, next to code | Jenkins |
| Vector store | pgvector (Postgres) | One small DB for Dagster metadata + vectors | Qdrant/Weaviate (extra service) |
| LLM tracing | MLflow Tracing | Already used for ML; no ClickHouse/Redis | Langfuse v3 (too heavy for the VPS) |
| LLM | Gemini (free tier) | Cost; function calling + structured output | Self-hosted LLM (VPS too small) |

## Privacy (GDPR by design)
Personal health inputs (weight, body measurements, progress) are processed **only in the browser**
(localStorage + client-side calculation). The API is stateless and logs no request bodies. The LLM
coach is opt-in and receives derived, non-identifying numbers only. Training data (NHANES) is public,
de-identified survey data.
