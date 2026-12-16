"""Body-composition phenotypes: k-means on NHANES DXA data.

Clusters are named from their centroids (fat %, lean-mass index), never by cluster id, because
k-means ids are not stable between runs. Each phenotype maps to a recommended program focus.
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

from .data import ARTIFACT_DIR, read_gold

FEATURES = ["bf_z", "lmi", "waist_to_height"]


def _prepare(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    out["lmi"] = out["lean_mass_kg"] / (out["height_cm"] / 100) ** 2          # lean mass index
    # body fat standardised within sex, since healthy ranges differ by sex
    out["bf_z"] = out.groupby("is_male")["label_body_fat_pct"].transform(lambda s: (s - s.mean()) / s.std())
    return out


def _name(c: pd.Series) -> tuple[str, str, str]:
    if c["bf_z"] > 0.6 and c["lmi"] < c["lmi_median"]:
        return ("higher_fat_lower_muscle", "Higher fat, lower muscle", "recomposition")
    if c["bf_z"] > 0.6:
        return ("higher_fat_higher_muscle", "Higher fat, solid muscle base", "fat_loss")
    if c["bf_z"] < -0.6 and c["lmi"] < c["lmi_median"]:
        return ("lean_lower_muscle", "Lean, lower muscle", "muscle_gain")
    if c["bf_z"] < -0.6:
        return ("lean_athletic", "Lean and muscular", "performance")
    return ("balanced", "Balanced composition", "recomposition")


def run(k: int = 5) -> dict:
    df = _prepare(read_gold("ml_body_composition_training"))
    scaler = StandardScaler().fit(df[FEATURES])
    km = KMeans(n_clusters=k, n_init=20, random_state=42).fit(scaler.transform(df[FEATURES]))
    df["cluster"] = km.labels_

    cent = df.groupby("cluster").agg(
        bf_z=("bf_z", "mean"), lmi=("lmi", "mean"), waist_to_height=("waist_to_height", "mean"),
        body_fat_pct=("label_body_fat_pct", "mean"), share=("participant_id", "count"),
    )
    cent["lmi_median"] = df["lmi"].median()
    cent["share"] = cent["share"] / len(df)
    named = [(cid, c, *_name(c)) for cid, c in cent.iterrows()]
    # Two clusters with the same profile are told apart by muscle (lean-mass index), not by id.
    by_code: dict[str, list] = {}
    for item in named:
        by_code.setdefault(item[2], []).append(item)
    resolved = []
    for code, items in by_code.items():
        if len(items) == 1:
            resolved.extend(items)
            continue
        items.sort(key=lambda it: it[1]["lmi"])
        for rank, (cid, c, _, label, program) in enumerate(items):
            tag = "less muscular" if rank == 0 else "more muscular" if rank == len(items) - 1 else "mid muscle"
            resolved.append((cid, c, f"{code}_{tag.split()[0]}", f"{label}, {tag}", program))
    phenotypes = []
    for cid, c, code, label, program in sorted(resolved, key=lambda it: it[1]["bf_z"]):
        phenotypes.append({
            "code": code, "label": label, "program_focus": program,
            "centroid": {k2: round(float(c[k2]), 3) for k2 in ["bf_z", "lmi", "waist_to_height", "body_fat_pct"]},
            "population_share": round(float(c["share"]), 3),
            "_scaled_center": km.cluster_centers_[cid].tolist(),
        })
    result = {"scaler_mean": scaler.mean_.tolist(), "scaler_scale": scaler.scale_.tolist(),
              "features": FEATURES, "phenotypes": phenotypes,
              "sex_bf_stats": {str(int(s)): {"mean": float(g.mean()), "std": float(g.std())}
                               for s, g in df.groupby("is_male")["label_body_fat_pct"]}}
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    (ARTIFACT_DIR / "phenotypes.json").write_text(json.dumps(result, indent=2))
    return result


def assign(model: dict, is_male: int, body_fat_pct: float, lean_mass_kg: float, height_cm: float,
           waist_cm: float) -> dict:
    stats = model["sex_bf_stats"][str(is_male)]
    x = np.array([(body_fat_pct - stats["mean"]) / stats["std"], lean_mass_kg / (height_cm / 100) ** 2,
                  waist_cm / height_cm])
    z = (x - np.array(model["scaler_mean"])) / np.array(model["scaler_scale"])
    best = min(model["phenotypes"], key=lambda p: float(np.sum((z - np.array(p["_scaled_center"])) ** 2)))
    return {k: v for k, v in best.items() if not k.startswith("_")}
