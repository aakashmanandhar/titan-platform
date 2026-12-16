"""Offline tests for source parsers, using payload shapes taken from each API's documentation."""

import pandas as pd
from titan_orchestration.extract import nhanes, open_food_facts, usda, wger


def test_off_flatten_maps_nutrients_and_joins_tags():
    product = {
        "code": "0123456789012",
        "product_name": "Whey Isolate Vanilla",
        "brands": "Acme",
        "labels_tags": ["en:informed-sport", "en:gluten-free"],
        "nutriments": {"proteins_100g": 86.0, "sugars_100g": 1.2, "energy-kcal_100g": 370},
    }
    row = open_food_facts.flatten_product(product)
    assert row["protein_g_100g"] == 86.0
    assert row["sugars_g_100g"] == 1.2
    assert row["labels_tags"] == "en:informed-sport|en:gluten-free"
    assert row["fat_g_100g"] is None


def test_off_to_frame_dedupes_on_code():
    df = open_food_facts.to_frame([{"code": 1, "nutriments": {}}, {"code": 1, "nutriments": {}}])
    assert len(df) == 1 and df["code"].iloc[0] == "1"


def test_wger_flatten_picks_english_and_strips_html():
    ex = {
        "id": 9, "uuid": "u", "category": {"name": "Chest"},
        "muscles": [{"name_en": "Chest"}], "muscles_secondary": [{"name": "Triceps brachii"}],
        "equipment": [{"name": "Barbell"}],
        "translations": [
            {"language": 1, "name": "Bankdrücken", "description": "<p>de</p>"},
            {"language": 2, "name": "Bench Press", "description": "<p>Lie on the <b>bench</b>.</p>"},
        ],
        "images": [{"image": "a.png", "is_main": False}, {"image": "b.png", "is_main": True}],
        "license": {"short_name": "CC-BY-SA 4"},
    }
    row = wger.flatten(ex)
    assert row["name"] == "Bench Press"
    assert row["description"] == "Lie on the bench."
    assert row["image_url"] == "b.png"
    assert row["secondary_muscles"] == "Triceps brachii"


def test_wger_flatten_skips_without_english():
    assert wger.flatten({"translations": [{"language": 1, "name": "x"}]}) is None


def test_usda_flatten_maps_nutrient_numbers():
    food = {
        "fdcId": 1, "description": "Chicken breast", "dataType": "Foundation",
        "foodNutrients": [
            {"number": "203", "amount": 31.0}, {"number": "208", "amount": 165},
            {"number": "504", "amount": 2.5}, {"number": "999", "amount": 7},
        ],
    }
    row = usda.flatten(food)
    assert row["protein_g_100g"] == 31.0
    assert row["energy_kcal_100g"] == 165
    assert row["leucine_g_100g"] == 2.5
    assert row["fat_g_100g"] is None


def test_nhanes_url_and_xpt_column_whitelist(tmp_path):
    import pyreadstat

    assert nhanes.file_url("DXX", "J").endswith("/2017/DataFiles/DXX_J.xpt")
    df = pd.DataFrame({"SEQN": [1.0, 2.0], "DXDTOPF": [24.5, 31.2], "SECRETX": [9.0, 9.0]})
    path = tmp_path / "t.xpt"
    pyreadstat.write_xport(df, str(path), file_format_version=5, table_name="DXX")
    out = nhanes.read_xpt(path.read_bytes(), ["SEQN", "DXDTOPF"])
    assert list(out.columns) == ["SEQN", "DXDTOPF"]
    assert out["DXDTOPF"].tolist() == [24.5, 31.2]


class _FlakySession:
    """Serves 3 pages of 2 products; fails once on page 2 to simulate a 503 mid-run."""

    def __init__(self, fail_on_page=None):
        self.calls, self.fail_on_page = [], fail_on_page

    def get_json(self, url, params=None):
        page = params["page"]
        self.calls.append(page)
        if page == self.fail_on_page:
            self.fail_on_page = None
            raise RuntimeError("Retryable HTTP 503")
        products = [{"code": f"{page}{i}", "nutriments": {}} for i in range(2)] if page <= 3 else []
        return {"count": 600, "products": products}


def test_off_extract_resumes_from_checkpoints(tmp_path):
    import pytest

    ckpt = tmp_path / "ckpt"
    first = _FlakySession(fail_on_page=2)
    with pytest.raises(RuntimeError):
        open_food_facts.extract(first, checkpoint_dir=ckpt)
    assert (ckpt / "page_0001.json").exists()            # page 1 survived the failure

    second = _FlakySession()
    df = open_food_facts.extract(second, checkpoint_dir=ckpt)
    assert 1 not in second.calls                          # resumed: page 1 not fetched again
    assert len(df) == 6
    assert not list(ckpt.glob("page_*.json"))             # complete run clears checkpoints
