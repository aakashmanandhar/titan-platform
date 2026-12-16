"""Read gold tables from whichever engine is active (DuckDB locally / in CI, Databricks in prod)."""

from __future__ import annotations

import os
from pathlib import Path

import pandas as pd

REPO_ROOT = Path(__file__).resolve().parents[2]
ARTIFACT_DIR = Path(os.getenv("TITAN_ARTIFACT_DIR", REPO_ROOT / "data" / "artifacts"))


def read_gold(table: str, schema: str = "gold") -> pd.DataFrame:
    engine = os.getenv("TITAN_ENGINE", "duckdb")
    if engine == "databricks":
        from databricks import sql  # auth from DATABRICKS_* env vars

        catalog = os.getenv("TITAN_CATALOG", "titan_dev")
        with sql.connect(
            server_hostname=os.environ["DATABRICKS_HOST"].replace("https://", ""),
            http_path=os.environ["DATABRICKS_HTTP_PATH"],
            access_token=os.environ["DATABRICKS_TOKEN"],
        ) as conn, conn.cursor() as cur:
            cur.execute(f"SELECT * FROM {catalog}.{schema}.{table}")  # noqa: S608 (identifiers are internal)
            return cur.fetchall_arrow().to_pandas()

    import duckdb

    path = os.getenv("TITAN_DUCKDB_PATH", str(REPO_ROOT / "data" / "titan.duckdb"))
    with duckdb.connect(path, read_only=True) as con:
        return con.sql(f"SELECT * FROM {schema}.{table}").df()  # noqa: S608
