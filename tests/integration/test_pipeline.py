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
    monkeypatch.setenv("TITAN_SERVING_DIR", str(tmp_path / "serving"))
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
    index = json.loads((snap / "powders_index.json").read_text())
    rows = [dict(zip(index["columns"], r, strict=True)) for r in index["items"]]
    assert meta["files"]["powders_index.json"] == len(rows) > 50
    assert all(0 <= r["titan_score"] <= 100 for r in rows)
    # every product's detail is in exactly the shard the app will request
    for r in rows[:25]:
        shard = json.loads((snap / "powders" / f"{export.shard_of(r['product_code'])}.json").read_text())
        detail = next(d for d in shard if d["product_code"] == r["product_code"])
        assert "alternatives" in detail and detail["titan_score"] == r["titan_score"]
    assert len(list((snap / "powders").glob("*.json"))) == export.SHARDS
    stats = json.loads((snap / "stats.json").read_text())
    assert stats["powder_feed_quality"]["accepted"] == len(rows)
    assert (snap / "phenotypes.json").exists()
    # the full product file is for the API and coach only: it must not be published with the web app
    assert (Path(os.environ["TITAN_SERVING_DIR"]) / "powders_full.json").exists()
    assert not (snap / "powders_full.json").exists()
