"""dbt models as Dagster assets: silver, gold, snapshots and their tests, with full lineage."""

import os
from pathlib import Path

from dagster import AssetExecutionContext
from dagster_dbt import DbtCliResource, DbtProject, dbt_assets

from ..config import REPO_ROOT

DBT_DIR = Path(os.getenv("TITAN_DBT_DIR", REPO_ROOT / "dbt"))

dbt_project = DbtProject(
    project_dir=DBT_DIR,
    profiles_dir=DBT_DIR,
    target=os.getenv("TITAN_DBT_TARGET", "local"),
)
# In `dagster dev`, (re)build the manifest automatically; in production it is built in CI/Docker.
dbt_project.prepare_if_dev()


@dbt_assets(manifest=dbt_project.manifest_path)
def titan_dbt_assets(context: AssetExecutionContext, dbt: DbtCliResource):
    # `build` = seed + run + snapshot + test in DAG order; failing tests stop downstream models.
    yield from dbt.cli(["build"], context=context).stream()


def dbt_resource() -> DbtCliResource:
    return DbtCliResource(project_dir=dbt_project)
