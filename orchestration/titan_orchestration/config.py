"""Runtime settings, read from environment variables only (never from files in git)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class Settings:
    engine: str = field(default_factory=lambda: os.getenv("TITAN_ENGINE", "duckdb"))
    lake_dir: Path = field(
        default_factory=lambda: Path(os.getenv("TITAN_LAKE_DIR", REPO_ROOT / "data" / "lake"))
    )
    duckdb_path: Path = field(
        default_factory=lambda: Path(
            os.getenv("TITAN_DUCKDB_PATH", REPO_ROOT / "data" / "titan.duckdb")
        )
    )
    catalog: str = field(default_factory=lambda: os.getenv("TITAN_CATALOG", "titan_dev"))
    usda_api_key: str = field(default_factory=lambda: os.getenv("USDA_FDC_API_KEY", "DEMO_KEY"))
    user_agent: str = "TitanPlatform/0.1 (+https://aakashmanandhar.tech/titan)"

    @property
    def is_databricks(self) -> bool:
        return self.engine == "databricks"


def get_settings() -> Settings:
    return Settings()
