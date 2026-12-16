"""Runs after `dbt build` on the fixtures (see CI): trains the models and exports snapshots."""

import json
import os
from pathlib import Path

import pytest

DB = Path(os.getenv("TITAN_DUCKDB_PATH", "data/titan.duckdb"))
pytestmark = pytest.mark.skipif(not DB.exists(), reason="run `dbt build` on the fixtures first")


@pytest.fixture(autouse=True)
def _isolated_dirs(tmp_path, monkeypatch):
    monkeypatch.setenv("TITAN_ARTIFACT_DIR", str(tmp_path / "art"))
    monkeypatch.setenv("TITAN_SNAPSHOT_DIR", str(tmp_path / "snap"))
    monkeypatch.setenv("MLFLOW_TRACKING_URI", f"sqlite:///{tmp_path / 'mlflow.db'}")
    import importlib

    import titan_ml.data as data

    importlib.reload(data)
    yield


def test_body_fat_model_beats_rfm_baseline():
    from titan_ml import body_fat

    card = body_fat.run()
    assert card["metrics"]["mae"] < card["metrics"]["baseline_mae"]
    assert card["gate"]["promoted"] is True


def test_snapshots_are_complete_and_valid(tmp_path):
    import importlib

    from titan_ml import body_fat, export, phenotypes

    importlib.reload(export)
    body_fat.run(log_to_mlflow=False)
    phenotypes.run()
    meta = export.run()
    snap = Path(os.environ["TITAN_SNAPSHOT_DIR"])
    powders = json.loads((snap / "powders.json").read_text())
    assert meta["files"]["powders.json"] == len(powders) > 50
    assert all(0 <= p["titan_score"] <= 100 for p in powders)
    assert all("alternatives" in p for p in powders)
    assert (snap / "phenotypes.json").exists()
