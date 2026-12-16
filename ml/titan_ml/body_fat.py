"""Body-fat % estimator trained on NHANES DXA scans.

- Features a user can measure at home: sex, age, height, weight, waist.
- Point model: gradient-boosted trees. Interval: quantile models at the 10th/90th percentile,
  so the app shows a range, not false precision.
- Baseline: Relative Fat Mass (RFM; Woolcott & Bergman 2018, validated on NHANES DXA):
  RFM = 64 - 20 * (height / waist) + 12 * female. A model that cannot beat it is not promoted.
- Tracking: every run is logged to MLflow (params, metrics, model, signature). The model is
  registered and gets the `champion` alias only if it beats both the baseline and the current champion.
"""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error

from .data import ARTIFACT_DIR, read_gold

FEATURES = ["is_male", "age_years", "height_cm", "weight_kg", "waist_cm", "bmi", "waist_to_height"]
LABEL = "label_body_fat_pct"
MODEL_NAME = os.getenv("TITAN_BODY_FAT_MODEL_NAME", "titan_body_fat_estimator")


def rfm(df: pd.DataFrame) -> np.ndarray:
    female = 1 - df["is_male"].to_numpy()
    return 64 - 20 * (df["height_cm"].to_numpy() / df["waist_cm"].to_numpy()) + 12 * female


@dataclass
class Metrics:
    mae: float
    rmse: float
    r2: float
    baseline_mae: float
    interval_coverage: float     # share of test rows whose true value lies in the 10-90% band
    n_train: int
    n_test: int


def _model(loss: str = "squared_error", quantile: float | None = None) -> HistGradientBoostingRegressor:
    kw = {"quantile": quantile} if quantile is not None else {}
    return HistGradientBoostingRegressor(
        loss=loss, max_iter=400, learning_rate=0.05, max_leaf_nodes=31, min_samples_leaf=40,
        l2_regularization=1.0, early_stopping=True, validation_fraction=0.15, random_state=42, **kw,
    )


def train(df: pd.DataFrame) -> tuple[dict, Metrics]:
    train_df, test_df = df[df["split"] == "train"], df[df["split"] == "test"]
    x_tr, y_tr = train_df[FEATURES].astype(float), train_df[LABEL]
    x_te, y_te = test_df[FEATURES].astype(float), test_df[LABEL]

    models = {
        "point": _model().fit(x_tr, y_tr),
        "p10": _model("quantile", 0.10).fit(x_tr, y_tr),
        "p90": _model("quantile", 0.90).fit(x_tr, y_tr),
    }
    pred = models["point"].predict(x_te)
    lo, hi = models["p10"].predict(x_te), models["p90"].predict(x_te)
    metrics = Metrics(
        mae=float(mean_absolute_error(y_te, pred)),
        rmse=float(root_mean_squared_error(y_te, pred)),
        r2=float(r2_score(y_te, pred)),
        baseline_mae=float(mean_absolute_error(y_te, rfm(test_df))),
        interval_coverage=float(np.mean((y_te >= lo) & (y_te <= hi))),
        n_train=len(train_df),
        n_test=len(test_df),
    )
    return models, metrics


def predict(models: dict, row: dict) -> dict:
    x = pd.DataFrame([{**row, "bmi": row["weight_kg"] / (row["height_cm"] / 100) ** 2,
                       "waist_to_height": row["waist_cm"] / row["height_cm"]}])[FEATURES]
    point = float(models["point"].predict(x)[0])
    lo, hi = sorted([float(models["p10"].predict(x)[0]), float(models["p90"].predict(x)[0])])
    return {"body_fat_pct": round(point, 1), "low": round(min(lo, point), 1), "high": round(max(hi, point), 1)}


def _log_and_gate(models: dict, metrics: Metrics, sample: pd.DataFrame) -> dict:
    """Log to MLflow, register, and promote to `champion` only if it beats baseline and champion."""
    import mlflow
    from mlflow.models import infer_signature

    mlflow.set_tracking_uri(os.getenv("MLFLOW_TRACKING_URI", f"sqlite:///{ARTIFACT_DIR / 'mlflow.db'}"))
    mlflow.set_experiment("titan-body-fat")
    with mlflow.start_run() as run:
        mlflow.log_params({"model": "HistGradientBoostingRegressor", "features": ",".join(FEATURES),
                           "quantiles": "0.1,0.9"})
        mlflow.log_metrics({k: v for k, v in asdict(metrics).items()})
        info = mlflow.sklearn.log_model(
            models["point"], name="model", registered_model_name=MODEL_NAME,
            signature=infer_signature(sample[FEATURES].astype(float),
                                      models["point"].predict(sample[FEATURES].astype(float))),
            input_example=sample[FEATURES].astype(float).head(3),
            # skops (safe) serialisation: we explicitly trust only the tree type our own pipeline produced
            skops_trusted_types=["sklearn.ensemble._hist_gradient_boosting.predictor.TreePredictor"],
        )
        version = info.registered_model_version

    client = mlflow.MlflowClient()
    try:
        champ = client.get_model_version_by_alias(MODEL_NAME, "champion")
        champ_mae = client.get_run(champ.run_id).data.metrics["mae"]
    except Exception:  # no champion yet
        champ_mae = float("inf")

    beats_baseline = metrics.mae < metrics.baseline_mae
    promoted = beats_baseline and metrics.mae <= champ_mae
    if promoted:
        client.set_registered_model_alias(MODEL_NAME, "champion", version)
    else:
        client.set_registered_model_alias(MODEL_NAME, "challenger", version)
    return {"run_id": run.info.run_id, "version": version, "promoted": promoted,
            "beats_baseline": beats_baseline, "champion_mae_before": champ_mae}


def run(log_to_mlflow: bool = True) -> dict:
    df = read_gold("ml_body_composition_training")
    models, metrics = train(df)
    gate = _log_and_gate(models, metrics, df) if log_to_mlflow else {"promoted": True}

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    if gate["promoted"]:
        joblib.dump(models, ARTIFACT_DIR / "body_fat_models.joblib")
    card = {
        "model": MODEL_NAME, "features": FEATURES, "label": "DXA total body fat %",
        "training_data": "CDC NHANES 2011-2018, adults 18-59 with valid whole-body DXA",
        "baseline": "Relative Fat Mass (Woolcott & Bergman 2018)",
        "metrics": asdict(metrics), "gate": gate,
        "limitations": [
            "Trained on a US population sample; accuracy may differ for other populations.",
            "Not valid for under-18s, over-59s, pregnancy or amputations.",
            "An estimate with an uncertainty band, not a medical measurement.",
        ],
    }
    (ARTIFACT_DIR / "body_fat_model_card.json").write_text(json.dumps(card, indent=2, default=str))
    return card
