"""Bronze landing zone.

Every extract is written as an immutable, timestamped Parquet file with lineage columns.
- duckdb engine:     data/lake/bronze/<source>/<source>_<ts>.parquet (local / CI)
- databricks engine: also uploaded to the Unity Catalog volume /Volumes/<catalog>/bronze/landing/<source>/
"""


import io
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
from dagster import ConfigurableResource

from ..config import get_settings


class LakeResource(ConfigurableResource):
    def write_bronze(self, source: str, df: pd.DataFrame, run_id: str) -> dict:
        settings = get_settings()
        ts = datetime.now(timezone.utc)
        df = df.copy()
        df["_source"] = source
        df["_ingested_at"] = ts.isoformat()
        df["_run_id"] = run_id

        filename = f"{source}_{ts.strftime('%Y%m%dT%H%M%SZ')}.parquet"
        local_dir = Path(settings.lake_dir) / "bronze" / source
        local_dir.mkdir(parents=True, exist_ok=True)
        local_path = local_dir / filename
        df.to_parquet(local_path, index=False)

        # Keep a stable "latest" pointer for local dbt sources.
        latest = local_dir / "latest.parquet"
        df.to_parquet(latest, index=False)

        location = str(local_path)
        if settings.is_databricks:
            location = self._upload_to_volume(settings.catalog, source, filename, df)
        return {"location": location, "rows": len(df), "columns": list(df.columns)}

    @staticmethod
    def _upload_to_volume(catalog: str, source: str, filename: str, df: pd.DataFrame) -> str:
        from databricks.sdk import WorkspaceClient  # auth via DATABRICKS_HOST/TOKEN env vars

        buf = io.BytesIO()
        df.to_parquet(buf, index=False)
        buf.seek(0)
        path = f"/Volumes/{catalog}/bronze/landing/{source}/{filename}"
        WorkspaceClient().files.upload(path, buf, overwrite=False)
        return path
