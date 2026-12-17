import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="module")
def snapshots(tmp_path_factory):
    """Build snapshots from the fixture warehouse if it exists, else a tiny hand-made one."""
    snap = tmp_path_factory.mktemp("snap")
    (snap / "powders_full.json").write_text(json.dumps([
        {"product_code": "1", "product_name": "Test Whey Isolate", "brand": "B", "protein_type": "whey_isolate",
         "titan_score": 80, "protein_g_100g": 88, "sugars_g_100g": 1, "cost_per_25g_protein_eur": 0.9,
         "certification_status": "label_claimed", "certification_program": "informed_sport",
         "flag_amino_spiking": False, "is_vegan": False},
        {"product_code": "2", "product_name": "Test Pea", "brand": "C", "protein_type": "pea", "titan_score": 55,
         "protein_g_100g": 78, "sugars_g_100g": 1, "cost_per_25g_protein_eur": None,
         "certification_status": "none", "certification_program": None, "flag_amino_spiking": False,
         "is_vegan": True},
    ]))
    (snap / "certifications.json").write_text(json.dumps([
        {"program_code": "informed_sport", "program_name": "Informed Sport", "lot_lookup_url": "https://x"}]))
    (snap / "foods.json").write_text(json.dumps([
        {"food_name": "Tuna", "protein_g_100g": 25.5, "energy_kcal_100g": 116, "protein_g_per_100kcal": 22,
         "origin": "animal"}]))
    return snap


def test_mcp_tools_listed_and_callable(snapshots, monkeypatch):
    monkeypatch.setenv("TITAN_SNAPSHOT_DIR", str(snapshots))
    monkeypatch.setenv("TITAN_SERVING_DIR", str(snapshots))
    monkeypatch.delenv("TITAN_PG_DSN", raising=False)
    sys.path.insert(0, str(ROOT / "mcp_server"))
    import importlib

    import titan_rag.tools as tools

    importlib.reload(tools)
    from titan_mcp import server

    importlib.reload(server)
    names = {t.name for t in asyncio.run(server.mcp.list_tools())}
    assert {"search_powders", "check_certification", "calculate_targets", "query_knowledge_base"} <= names

    assert server.search_powders(vegan_only=True)[0]["product_code"] == "2"
    assert server.check_certification("1")["status"] == "label_claimed"
    t = server.calculate_targets("male", 30, 180, 85, 22, "moderate", "fat_loss", 8)
    assert t["daily_kcal"] >= 1500 and t["end"]["weight_kg"] < 85
    assert server.query_knowledge_base("amino spiking glycine")[0]["title"] == "Amino spiking"


@pytest.mark.skipif(os.name == "nt", reason="stdio smoke test")
def test_mcp_server_module_imports_cleanly():
    out = subprocess.run([sys.executable, "-c", "import titan_mcp.server as s; print(s.mcp.name)"],
                         cwd=ROOT / "mcp_server", capture_output=True, text=True, timeout=120)
    assert out.stdout.strip() == "titan", out.stderr
