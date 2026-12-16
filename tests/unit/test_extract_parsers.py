"""Offline tests for source parsers, using payload shapes taken from each API's documentation."""

import pandas as pd
import pytest
from titan_orchestration.extract import nhanes, open_food_facts, usda, wger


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



OFF_FIXTURE_SQL = """
COPY (
  SELECT * FROM (VALUES
    ('0123456789012',
     [{'lang': 'main', 'text': 'Isolat de whey'}, {'lang': 'en', 'text': 'Whey Isolate Vanilla'}],
     'Acme, Acme Labs', '1 kg', '30 g', '30',
     ['en:dietary-supplements', 'en:protein-powders'], ['en:informed-sport'], ['en:germany'],
     ['en:vegetarian'], ['en:milk'],
     [{'lang': 'main', 'text': 'whey protein isolate, cocoa'}],
     NULL, 4, 1700000000::BIGINT, 0.8::FLOAT,
     [{'key': 'front_en', 'imgid': 1, 'rev': 7, 'uploaded_t': 1::BIGINT, 'uploader': 'x'}],
     [{'name': 'proteins', 'value': 86.0, '100g': 86.0, 'serving': 25.8, 'unit': 'g'},
      {'name': 'sugars', 'value': 1.2, '100g': 1.2, 'serving': 0.4, 'unit': 'g'},
      {'name': 'energy-kcal', 'value': 370, '100g': 370, 'serving': 111, 'unit': 'kcal'}]),
    ('0123456789012',                                                     -- older duplicate barcode
     [{'lang': 'en', 'text': 'Old name'}], 'Acme', '1 kg', '30 g', '30',
     ['en:protein-powders'], [], [], [], [], [], NULL, NULL, 1600000000::BIGINT, 0.5::FLOAT, [],
     [{'name': 'proteins', 'value': 80.0, '100g': 80.0, 'serving': NULL, 'unit': 'g'}]),
    ('4000000000001',                                                     -- not a protein powder
     [{'lang': 'en', 'text': 'Chocolate bar'}], 'Other', '100 g', NULL, NULL,
     ['en:chocolates'], [], [], [], [], [], 'e', 4, 1700000000::BIGINT, 0.9::FLOAT, [],
     [{'name': 'proteins', 'value': 6.0, '100g': 6.0, 'serving': NULL, 'unit': 'g'}]),
    ('76543210',                                                          -- short barcode, no English
     [{'lang': 'de', 'text': 'Erbsenprotein'}], 'Planta', '500 g', NULL, NULL,
     ['en:protein-powders'], ['en:vegan'], [], ['en:vegan'], [], [], NULL, NULL,
     1650000000::BIGINT, 0.6::FLOAT, [], [])
  ) AS t(code, product_name, brands, quantity, serving_size, serving_quantity, categories_tags,
         labels_tags, countries_tags, ingredients_analysis_tags, allergens_tags, ingredients_text,
         nutriscore_grade, nova_group, last_modified_t, completeness, images, nutriments)
) TO '{path}' (FORMAT parquet)
"""


def test_off_parquet_export_filters_pivots_and_dedupes(tmp_path):
    import duckdb

    path = tmp_path / "food.parquet"
    duckdb.connect().execute(OFF_FIXTURE_SQL.replace("{path}", str(path)))
    df = open_food_facts.extract(source=str(path), mode="hf")

    assert sorted(df["code"]) == ["0123456789012", "76543210"]          # category filter + dedupe
    whey = df.set_index("code").loc["0123456789012"]
    assert whey["product_name"] == "Whey Isolate Vanilla"                 # English preferred
    assert whey["protein_g_100g"] == 86.0 and whey["sugars_g_100g"] == pytest.approx(1.2)
    assert whey["protein_g_serving"] == pytest.approx(25.8) and whey["serving_quantity"] == 30.0
    assert whey["labels_tags"] == "en:informed-sport"
    assert whey["ingredients_text"] == "whey protein isolate, cocoa"     # falls back to main language
    assert whey["image_front_url"].endswith("/012/345/678/9012/front_en.7.400.jpg")
    pea = df.set_index("code").loc["76543210"]
    assert pea["product_name"] == "Erbsenprotein" and pd.isna(pea["protein_g_100g"])
    assert pd.isna(pea["image_front_url"])
    assert set(open_food_facts.NUTRIENTS.values()) <= set(df.columns)


def test_off_image_folder_rules():
    assert open_food_facts.image_folder("3017620422003") == "301/762/042/2003"
    assert open_food_facts.image_folder("12345678") == "12345678"


CSV_HEADER = ["code", "product_name", "brands", "quantity", "serving_size", "serving_quantity",
              "categories_tags", "labels_tags", "countries_tags", "ingredients_text",
              "ingredients_analysis_tags", "nutriscore_grade", "nova_group", "image_url",
              "last_modified_t", "completeness", "energy-kcal_100g", "proteins_100g", "sugars_100g",
              "fat_100g", "carbohydrates_100g", "proteins_serving", "unrelated_column"]
CSV_ROWS = [
    ["0123456789012", "Whey Isolate Vanilla", "Acme", "1 kg", "30 g", "30",
     "en:dietary-supplements,en:protein-powders", "en:informed-sport,en:gluten-free", "en:germany",
     "whey protein isolate, cocoa", "en:vegetarian", "", "4", "https://img/1.jpg", "1700000000", "0.8",
     "370", "86", "1.2", "1.5", "5", "25.8", "x"],
    ["0123456789012", "Old name", "Acme", "1 kg", "", "", "en:protein-powders", "", "", "", "", "", "",
     "", "1600000000", "0.5", "", "80", "", "", "", "", "x"],
    ["4000000000001", "Chocolate bar", "Other", "100 g", "", "", "en:chocolates", "", "", "", "", "e",
     "4", "", "1700000000", "0.9", "530", "6", "50", "30", "60", "", "x"],
    ["76543210", "Erbsenprotein", "Planta", "500 g", "", "", "en:protein-powders", "en:vegan", "", "",
     "en:vegan", "", "", "", "1650000000", "0.6", "", "not-a-number", "", "", "", "", "x"],
]


def test_off_csv_export_filters_maps_and_dedupes(tmp_path):
    import gzip

    path = tmp_path / "products.csv.gz"
    with gzip.open(path, "wt", encoding="utf-8") as fh:
        for row in [CSV_HEADER, *CSV_ROWS]:
            fh.write("\t".join(row) + "\n")
    df = open_food_facts.extract(source=str(path), mode="csv")

    assert list(df.columns) == open_food_facts.OUTPUT_COLUMNS
    assert sorted(df["code"]) == ["0123456789012", "76543210"]          # category filter + dedupe
    whey = df.set_index("code").loc["0123456789012"]
    assert whey["product_name"] == "Whey Isolate Vanilla"                 # newest record kept
    assert whey["protein_g_100g"] == 86.0 and whey["carbs_g_100g"] == 5.0
    assert whey["protein_g_serving"] == pytest.approx(25.8) and whey["serving_quantity"] == 30.0
    assert whey["labels_tags"] == "en:informed-sport|en:gluten-free"     # comma lists -> pipe lists
    assert whey["image_front_url"] == "https://img/1.jpg"
    assert pd.isna(whey["allergens_tags"])                               # absent column -> null
    assert pd.isna(df.set_index("code").loc["76543210", "protein_g_100g"])  # bad number -> null


def test_off_csv_missing_required_column_fails_loudly(tmp_path):
    path = tmp_path / "bad.csv"
    path.write_text("code\tproduct_name\n1\tx\n")
    with pytest.raises(ValueError, match="missing required columns"):
        open_food_facts.extract(source=str(path), mode="csv")


class _Resp:
    def __init__(self, status, chunks, fail_after=None):
        self.status_code, self._chunks, self._fail_after = status, chunks, fail_after

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def raise_for_status(self):
        pass

    def iter_content(self, chunk_size):
        import requests

        for i, c in enumerate(self._chunks):
            if self._fail_after is not None and i == self._fail_after:
                raise requests.ConnectionError("dropped")
            yield c


class _Session:
    """First request drops after one chunk; the retry must resume with a Range header."""

    def __init__(self):
        self.headers, self.range_headers = {"User-Agent": "python-requests/2.34"}, []

    def get(self, url, headers=None, stream=True, timeout=None):
        self.range_headers.append((headers or {}).get("Range"))
        if len(self.range_headers) == 1:
            return _Resp(200, [b"hello ", b"world"], fail_after=1)
        return _Resp(206, [b"world"])


def test_download_resumes_after_dropped_connection(tmp_path, monkeypatch):
    monkeypatch.setattr(open_food_facts.time, "sleep", lambda s: None)
    sess = _Session()
    out = open_food_facts.download("https://x/y.csv.gz", tmp_path / "y.csv.gz", session=sess)
    assert out.read_bytes() == b"hello world"
    assert sess.range_headers == [None, "bytes=6-"]
    assert sess.headers["User-Agent"].startswith("TitanPlatform/")     # never python-requests/x
    # a fresh cached copy is reused without any request
    open_food_facts.download("https://x/y.csv.gz", out, session=sess)
    assert len(sess.range_headers) == 2


def test_open_prices_export_filters_to_tracked_powders(tmp_path):
    import duckdb
    from titan_orchestration.extract import open_prices

    path = tmp_path / "prices.parquet"
    duckdb.connect().execute(f"""
        COPY (SELECT * FROM (VALUES
            (1::BIGINT, 'PRODUCT', '0123456789012', 39.99, false, NULL, 'EUR', DATE '2026-11-01', 'Deutschland'),
            (2::BIGINT, 'PRODUCT', '0123456789012', 34.99, true,  NULL, 'EUR', DATE '2026-12-01', 'Deutschland'),
            (3::BIGINT, 'PRODUCT', '9999999999999', 2.49,  false, NULL, 'EUR', DATE '2026-12-01', 'France'),
            (4::BIGINT, 'CATEGORY', NULL,           3.10,  false, 'KILOGRAM', 'EUR', DATE '2026-12-01', 'France')
        ) AS t(id, type, product_code, price, price_is_discounted, price_per, currency, date,
               location_osm_address_country)) TO '{path}' (FORMAT parquet)""")
    df = open_prices.extract_from_file(str(path), ["0123456789012", "76543210"])
    assert sorted(df["price_id"].tolist()) == [1, 2]                        # only tracked barcodes
    assert df["price"].tolist() == [39.99, 34.99] or df["price"].tolist() == [34.99, 39.99]
    assert set(df["country"]) == {"Deutschland"} and df["price_date"].iloc[0].startswith("2026-")
    assert list(df.columns) == list(open_prices.SCHEMA)


def test_open_prices_no_match_returns_typed_empty_frame(tmp_path):
    import duckdb
    from titan_orchestration.extract import open_prices

    path = tmp_path / "prices.parquet"
    duckdb.connect().execute(
        f"COPY (SELECT 1::BIGINT AS id, '1' AS product_code, 2.0 AS price) TO '{path}' (FORMAT parquet)")
    df = open_prices.extract_from_file(str(path), ["no-such-code"])
    assert df.empty and list(df.columns) == list(open_prices.SCHEMA)
