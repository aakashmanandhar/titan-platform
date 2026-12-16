"""wger Workout Manager open exercise database (CC-BY-SA). https://wger.readthedocs.io"""

from __future__ import annotations

import re

import pandas as pd

from .http import RateLimitedSession

URL = "https://wger.de/api/v2/exerciseinfo/"
ENGLISH = 2
_TAGS = re.compile(r"<[^>]+>")


def _english(translations: list[dict]) -> dict:
    for t in translations or []:
        if t.get("language") == ENGLISH:
            return t
    return {}


def flatten(ex: dict) -> dict | None:
    en = _english(ex.get("translations", []))
    if not en.get("name"):
        return None
    images = ex.get("images") or []
    main = next((i for i in images if i.get("is_main")), images[0] if images else {})
    return {
        "exercise_id": ex.get("id"),
        "uuid": ex.get("uuid"),
        "name": en["name"].strip(),
        "description": _TAGS.sub("", en.get("description") or "").strip(),
        "category": (ex.get("category") or {}).get("name"),
        "primary_muscles": "|".join(m.get("name_en") or m.get("name") for m in ex.get("muscles", [])),
        "secondary_muscles": "|".join(
            m.get("name_en") or m.get("name") for m in ex.get("muscles_secondary", [])
        ),
        "equipment": "|".join(e.get("name") for e in ex.get("equipment", [])),
        "image_url": main.get("image"),
        "license": (ex.get("license") or {}).get("short_name"),
        "license_author": ex.get("license_author"),
        "last_update": ex.get("last_update"),
    }


def extract(session: RateLimitedSession, page_size: int = 100) -> pd.DataFrame:
    rows, url, params = [], URL, {"limit": page_size, "offset": 0}
    while url:
        payload = session.get_json(url, params=params)
        rows.extend(r for r in (flatten(e) for e in payload.get("results", [])) if r)
        url, params = payload.get("next"), None   # 'next' already carries the query string
    return pd.DataFrame(rows).drop_duplicates(subset=["exercise_id"])
