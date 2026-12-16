"""Dagster code location for Titan."""

from dagster import (
    AssetSelection,
    DefaultScheduleStatus,
    Definitions,
    ScheduleDefinition,
    define_asset_job,
)

from .assets.bronze import BRONZE_ASSETS, BRONZE_CHECKS
from .resources import LakeResource

ingest_job = define_asset_job("ingest_bronze", selection=AssetSelection.groups("bronze"))

weekly_ingest = ScheduleDefinition(
    job=ingest_job,
    cron_schedule="0 3 * * 1",          # Mondays 03:00 UTC
    default_status=DefaultScheduleStatus.RUNNING,
)

defs = Definitions(
    assets=[*BRONZE_ASSETS],
    asset_checks=[*BRONZE_CHECKS],
    jobs=[ingest_job],
    schedules=[weekly_ingest],
    resources={"lake": LakeResource()},
)
