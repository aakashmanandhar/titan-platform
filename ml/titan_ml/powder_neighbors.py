"""'Similar but better value' recommendations: nearest neighbours on nutrition + quality."""

from __future__ import annotations

import pandas as pd
from sklearn.neighbors import NearestNeighbors
from sklearn.preprocessing import StandardScaler

FEATURES = ["protein_g_100g", "sugars_g_100g", "fat_g_100g", "quality_index", "is_vegan_num"]


def build(df: pd.DataFrame, k: int = 6) -> dict[str, list[dict]]:
    d = df.copy()
    d["quality_index"] = d["quality_index"].fillna(0.6)
    d["is_vegan_num"] = d["is_vegan"].fillna(False).astype(int) * 3   # strong weight: diet constraint
    d[FEATURES] = d[FEATURES].fillna(d[FEATURES].median(numeric_only=True))
    x = StandardScaler().fit_transform(d[FEATURES])
    nn = NearestNeighbors(n_neighbors=min(k + 1, len(d))).fit(x)
    _, idx = nn.kneighbors(x)
    out: dict[str, list[dict]] = {}
    for i, row in enumerate(d.itertuples()):
        alts = []
        for j in idx[i][1:]:
            other = d.iloc[j]
            alts.append({
                "product_code": other["product_code"],
                "titan_score": int(other["titan_score"]),
                "cost_per_25g_protein_eur": None if pd.isna(other["cost_per_25g_protein_eur"])
                else float(other["cost_per_25g_protein_eur"]),
                "better_score": bool(other["titan_score"] > row.titan_score),
            })
        out[row.product_code] = alts
    return out
