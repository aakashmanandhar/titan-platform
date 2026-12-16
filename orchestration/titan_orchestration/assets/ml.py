"""ML and serving assets, downstream of the dbt gold layer."""

import sys

from dagster import AssetExecutionContext, AssetKey, MaterializeResult, MetadataValue, asset

from ..config import REPO_ROOT

sys.path.insert(0, str(REPO_ROOT / "ml"))

from titan_ml import body_fat, export, phenotypes  # noqa: E402

GOLD_TRAINING = AssetKey(["gold", "ml_body_composition_training"])


@asset(group_name="ml", compute_kind="mlflow", deps=[GOLD_TRAINING],
       description="Body-fat estimator (NHANES DXA) with MLflow tracking and a promotion gate.")
def ml_body_fat_model(context: AssetExecutionContext) -> MaterializeResult:
    card = body_fat.run()
    m, gate = card["metrics"], card["gate"]
    if not gate.get("promoted"):
        context.log.warning("New model did not beat the baseline/champion; serving model unchanged")
    return MaterializeResult(metadata={
        "mae": round(m["mae"], 3), "baseline_rfm_mae": round(m["baseline_mae"], 3),
        "r2": round(m["r2"], 3), "interval_coverage_10_90": round(m["interval_coverage"], 3),
        "promoted": gate.get("promoted"), "mlflow_run_id": gate.get("run_id"),
    })


@asset(group_name="ml", compute_kind="scikit-learn", deps=[GOLD_TRAINING],
       description="k-means body-composition phenotypes mapped to program focus.")
def ml_phenotypes() -> MaterializeResult:
    res = phenotypes.run()
    return MaterializeResult(metadata={
        "phenotypes": MetadataValue.json([{k: p[k] for k in ("code", "label", "program_focus",
                                                             "population_share")} for p in res["phenotypes"]]),
    })


@asset(group_name="serving", compute_kind="json",
       deps=[ml_body_fat_model, ml_phenotypes, AssetKey(["gold", "fct_protein_powders"]),
             AssetKey(["gold", "agg_powder_market"]), AssetKey(["gold", "fct_food_protein_sources"]),
             AssetKey(["gold", "dim_exercise"])],
       description="Validated static JSON snapshots for the web app (no personal data).")
def web_snapshots() -> MaterializeResult:
    meta = export.run()
    return MaterializeResult(metadata={"files": MetadataValue.json(meta["files"]),
                                       "generated_at": meta["generated_at"]})


ML_ASSETS = [ml_body_fat_model, ml_phenotypes, web_snapshots]
