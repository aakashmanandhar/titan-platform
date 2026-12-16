"""Open Food Facts (ODbL): protein-powder products from the official bulk exports.

Open Food Facts asks clients that need more than a few hundred products to use its data dumps
instead of the search API (which is limited to ~10 requests/minute and stops at 1,000 results).

Default source, `csv`: the daily CSV export on Open Food Facts' own static server. It is downloaded
once as a single streamed, resumable request into a local cache (re-used for TITAN_OFF_CACHE_HOURS),
then scanned locally with DuckDB. No account or token is needed.

Optional source, `hf` (set TITAN_OFF_SOURCE=hf and HF_TOKEN): the Parquet copy on Hugging Face,
scanned remotely with filter/column pushdown. Remote Parquet scans issue many small range requests,
so Hugging Face requires a token for them.

Both paths return the same flat, one-row-per-barcode frame that the silver models expect.
"""

from __future__ import annotations

import os
import time
from pathlib import Path

import duckdb
import pandas as pd
import requests

CSV_URL = os.getenv("TITAN_OFF_CSV_URL", "https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz")
HF_URL = os.getenv("TITAN_OFF_HF_URL", "hf://datasets/openfoodfacts/product-database/food.parquet")
CATEGORY = "en:protein-powders"
IMAGE_BASE = "https://images.openfoodfacts.org/images/products"
USER_AGENT = "TitanPlatform/0.1 (+https://aakashmanandhar.tech/titan)"

OUTPUT_COLUMNS = [
    "code", "product_name", "brands", "quantity", "serving_size", "serving_quantity", "categories_tags",
    "labels_tags", "countries_tags", "ingredients_text", "ingredients_analysis_tags", "allergens_tags",
    "nutriscore_grade", "nova_group", "image_front_url", "last_modified_t", "completeness",
    "energy_kcal_100g", "protein_g_100g", "carbs_g_100g", "sugars_g_100g", "fat_g_100g",
    "sat_fat_g_100g", "fiber_g_100g", "salt_g_100g", "protein_g_serving",
]

# Open Food Facts nutrient name -> output column (per 100 g)
NUTRIENTS = {
    "energy-kcal": "energy_kcal_100g",
    "proteins": "protein_g_100g",
    "carbohydrates": "carbs_g_100g",
    "sugars": "sugars_g_100g",
    "fat": "fat_g_100g",
    "saturated-fat": "sat_fat_g_100g",
    "fiber": "fiber_g_100g",
    "salt": "salt_g_100g",
}
TAG_COLUMNS = ["categories_tags", "labels_tags", "countries_tags", "ingredients_analysis_tags", "allergens_tags"]


# --------------------------------------------------------------------------------------------------
# Download: one streamed request, resumable with HTTP Range, cached by age
# --------------------------------------------------------------------------------------------------
def download(url: str, dest: Path, max_age_hours: float = 20, attempts: int = 5,
             session: requests.Session | None = None) -> Path:
    """Download `url` to `dest` unless a complete copy younger than `max_age_hours` exists.

    A partial `.part` file is resumed with a Range request after a dropped connection, so a slow or
    flaky link never restarts a ~1 GB transfer from zero. The file is moved into place atomically.
    """
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and time.time() - dest.stat().st_mtime < max_age_hours * 3600:
        return dest
    part = dest.with_name(dest.name + ".part")
    s = session or requests.Session()
    # Always identify as Titan: requests' default "python-requests/x" agent is refused (HTTP 403)
    # by Open Food Facts, and they ask every client to send a descriptive User-Agent.
    s.headers["User-Agent"] = USER_AGENT
    for attempt in range(1, attempts + 1):
        offset = part.stat().st_size if part.exists() else 0
        headers = {"Range": f"bytes={offset}-"} if offset else {}
        try:
            with s.get(url, headers=headers, stream=True, timeout=(30, 120)) as resp:
                if resp.status_code == 416:                    # already complete
                    break
                resp.raise_for_status()
                mode = "ab" if offset and resp.status_code == 206 else "wb"
                with open(part, mode) as fh:
                    for chunk in resp.iter_content(chunk_size=1 << 20):
                        fh.write(chunk)
            break
        except (requests.ConnectionError, requests.Timeout, requests.HTTPError):
            if attempt == attempts:
                raise
            time.sleep(min(2 ** attempt, 60))
    part.replace(dest)
    return dest


# --------------------------------------------------------------------------------------------------
# CSV export (default)
# --------------------------------------------------------------------------------------------------
_CSV_OPTIONS = "delim='\t', quote='', escape='', header=true, all_varchar=true, ignore_errors=true, " \
               "strict_mode=false, max_line_size=10000000, sample_size=20000"


def _csv_query(available: set[str]) -> str:
    def col(name: str, cast: str | None = None) -> str:
        if name not in available:
            return "NULL"
        quoted = f'"{name}"'
        return f"try_cast({quoted} AS {cast})" if cast else quoted

    def tags(name: str) -> str:
        return f"replace({col(name)}, ',', '|')" if name in available else "NULL"

    nutrients = ",\n        ".join(f"{col(k + '_100g', 'DOUBLE')} AS {v}" for k, v in NUTRIENTS.items())
    front = "image_front_url" if "image_front_url" in available else "image_url"
    return f"""
    SELECT
        {col('code')} AS code,
        {col('product_name')} AS product_name,
        {col('brands')} AS brands,
        {col('quantity')} AS quantity,
        {col('serving_size')} AS serving_size,
        {col('serving_quantity', 'DOUBLE')} AS serving_quantity,
        {", ".join(f"{tags(t)} AS {t}" for t in TAG_COLUMNS)},
        {col('ingredients_text')} AS ingredients_text,
        {col('nutriscore_grade')} AS nutriscore_grade,
        {col('nova_group', 'INTEGER')} AS nova_group,
        {col(front)} AS image_front_url,
        {col('last_modified_t', 'BIGINT')} AS last_modified_t,
        {col('completeness', 'DOUBLE')} AS completeness,
        {nutrients},
        {col('proteins_serving', 'DOUBLE')} AS protein_g_serving
    FROM read_csv($1, {_CSV_OPTIONS})
    WHERE list_contains(string_split(coalesce("categories_tags", ''), ','), '{CATEGORY}')
    """  # noqa: S608 - identifiers come from the file header allow-list; the path is a bound parameter


def _extract_csv(path: str) -> pd.DataFrame:
    con = duckdb.connect()
    try:
        con.execute("SET enable_progress_bar = false")
        describe = f"DESCRIBE SELECT * FROM read_csv($1, {_CSV_OPTIONS})"  # noqa: S608 - constant options
        header = {r[0] for r in con.execute(describe, [path]).fetchall()}
        missing = {"code", "categories_tags", "proteins_100g"} - header
        if missing:
            raise ValueError(f"Open Food Facts CSV is missing required columns: {sorted(missing)}")
        return con.execute(_csv_query(header), [path]).df()
    finally:
        con.close()


# --------------------------------------------------------------------------------------------------
# Hugging Face Parquet (optional, needs HF_TOKEN)
# --------------------------------------------------------------------------------------------------
def _localized(col: str) -> str:
    """English text, else the product's main language, else the first one available."""
    return (f"coalesce(list_filter({col}, lambda x: x.lang = 'en')[1].text, "
            f"list_filter({col}, lambda x: x.lang = 'main')[1].text, {col}[1].text)")


def _nutrient(name: str, field: str = '"100g"') -> str:
    return f"list_filter(nutriments, lambda n: n.name = '{name}')[1].{field}"


def build_parquet_query() -> str:
    nutrients = ",\n        ".join(f"{_nutrient(k)} AS {v}" for k, v in NUTRIENTS.items())
    tags = ",\n        ".join(f"array_to_string({c}, '|') AS {c}" for c in TAG_COLUMNS)
    return f"""
    SELECT
        code,
        {_localized('product_name')} AS product_name,
        brands, quantity, serving_size,
        try_cast(serving_quantity AS DOUBLE) AS serving_quantity,
        {tags},
        {_localized('ingredients_text')} AS ingredients_text,
        nutriscore_grade, nova_group, last_modified_t, completeness,
        list_filter(images, lambda i: i.key LIKE 'front%')[1].key AS front_image_key,
        list_filter(images, lambda i: i.key LIKE 'front%')[1].rev AS front_image_rev,
        {nutrients},
        {_nutrient('proteins', 'serving')} AS protein_g_serving
    FROM read_parquet($1)
    WHERE list_contains(categories_tags, '{CATEGORY}') AND code IS NOT NULL AND code <> ''
    """  # noqa: S608 - only module constants are interpolated; the source path is a bound parameter


def image_folder(code: str) -> str:
    """Open Food Facts image path: barcodes with 9+ digits are split 3/3/3/rest."""
    return f"{code[:3]}/{code[3:6]}/{code[6:9]}/{code[9:]}" if len(code) > 8 else code


def front_image_url(code: str, key, rev) -> str | None:
    if key is None or rev is None or pd.isna(key) or pd.isna(rev):
        return None
    return f"{IMAGE_BASE}/{image_folder(code)}/{key}.{int(rev)}.400.jpg"


def _extract_parquet(source: str) -> pd.DataFrame:
    con = duckdb.connect()
    try:
        con.execute("SET enable_progress_bar = false")
        token = os.getenv("HF_TOKEN")
        if source.startswith("hf://") and token:
            con.execute("CREATE SECRET hf (TYPE huggingface, TOKEN $1)", [token])
        df = con.execute(build_parquet_query(), [source]).df()
    finally:
        con.close()
    if df.empty:
        return df
    df["image_front_url"] = [front_image_url(str(c), k, r) for c, k, r in
                             zip(df["code"], df["front_image_key"], df["front_image_rev"], strict=True)]
    return df.drop(columns=["front_image_key", "front_image_rev"])


# --------------------------------------------------------------------------------------------------
# Entry point
# --------------------------------------------------------------------------------------------------
def _finalise(df: pd.DataFrame) -> pd.DataFrame:
    if df.empty:
        return df
    df = df[df["code"].notna() & (df["code"].astype(str).str.strip() != "")].copy()
    df["code"] = df["code"].astype(str).str.strip()
    for c in OUTPUT_COLUMNS:
        if c not in df.columns:
            df[c] = None
    # the export can contain the same barcode more than once; keep the most recently edited record
    df = df.sort_values("last_modified_t", ascending=False, na_position="last").drop_duplicates("code")
    return df[OUTPUT_COLUMNS].reset_index(drop=True)


def extract(source: str | None = None, mode: str | None = None, cache_dir: Path | None = None) -> pd.DataFrame:
    """Return protein-powder products.

    mode "csv" (default): `source` is a local CSV(.gz) path or a URL that is downloaded into `cache_dir`.
    mode "hf": `source` is a Parquet path or hf:// URL.
    """
    mode = mode or os.getenv("TITAN_OFF_SOURCE", "csv")
    if mode == "hf":
        return _finalise(_extract_parquet(source or HF_URL))
    source = source or CSV_URL
    if source.startswith(("http://", "https://")):
        if cache_dir is None:
            raise ValueError("cache_dir is required when downloading the CSV export")
        hours = float(os.getenv("TITAN_OFF_CACHE_HOURS", "20"))
        source = str(download(source, cache_dir / Path(source).name, max_age_hours=hours))
    return _finalise(_extract_csv(source))
