"""Dagster code location for Titan."""

from dagster import (
    AssetSelection,
    DefaultScheduleStatus,
    Definitions,
    ScheduleDefinition,
    define_asset_job,
)

from .assets.bronze import BRONZE_ASSETS, BRONZE_CHECKS
from .assets.dbt import dbt_resource, titan_dbt_assets
from .assets.ml import ML_ASSETS
from .assets.rag import rag_knowledge_base
from .resources import LakeResource
from .sensors import self_healing_triage

# Full refresh: ingest every source, then dbt build (silver -> gold, tests, snapshots).
refresh_job = define_asset_job(
    "titan_full_refresh",
    selection=AssetSelection.groups("bronze", "ml", "serving", "rag") | AssetSelection.assets(titan_dbt_assets),
)
transform_job = define_asset_job("titan_transform", selection=AssetSelection.assets(titan_dbt_assets))

weekly_refresh = ScheduleDefinition(
    job=refresh_job,
    cron_schedule="0 3 * * 1",          # Mondays 03:00 UTC
    default_status=DefaultScheduleStatus.RUNNING,
)

defs = Definitions(
    assets=[*BRONZE_ASSETS, titan_dbt_assets, *ML_ASSETS, rag_knowledge_base],
    asset_checks=[*BRONZE_CHECKS],
    jobs=[refresh_job, transform_job],
    schedules=[weekly_refresh],
    sensors=[self_healing_triage],
    resources={"lake": LakeResource(), "dbt": dbt_resource()},
)
