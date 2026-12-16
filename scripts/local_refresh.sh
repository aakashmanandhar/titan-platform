#!/usr/bin/env bash
# Full local refresh on real data with DuckDB: ingest -> dbt build -> ML -> web snapshots -> summary.
# Usage: scripts/local_refresh.sh [--skip-ingest]
# Needs: .venv (see README) and a .env with TITAN_ENGINE=duckdb, TITAN_LAKE_DIR, TITAN_DUCKDB_PATH,
#        TITAN_ARTIFACT_DIR and USDA_FDC_API_KEY. Logs go to data/logs/.
set -euo pipefail
cd "$(dirname "$0")/.."
source .venv/bin/activate
set -a; source .env; set +a
export DAGSTER_HOME="$PWD/data/dagster_home" MLFLOW_DISABLE_TELEMETRY=true
mkdir -p "$DAGSTER_HOME" data/logs
LOG=data/logs
step() { printf '\n==> %s\n' "$1"; }

if [[ "${1:-}" != "--skip-ingest" ]]; then
  step "1/4 Ingest bronze (Open Food Facts export, Open Prices, NHANES, wger, USDA)"
  (cd dbt && dbt deps --quiet && dbt parse --profiles-dir . --quiet)
  for asset in bronze_off_protein_powders bronze_off_prices bronze_nhanes_demographics \
               bronze_nhanes_body_measures bronze_nhanes_dxa bronze_wger_exercises bronze_usda_foods; do
    printf '   %-30s' "$asset"
    start=$(date +%s)
    if dagster asset materialize -m titan_orchestration.definitions --select "$asset" > "$LOG/$asset.log" 2>&1; then
      echo "ok ($(( $(date +%s) - start ))s)"
    else
      echo "FAILED -> see $LOG/$asset.log"; grep -E "Error|error:" "$LOG/$asset.log" | tail -3; exit 1
    fi
  done
fi

step "2/4 dbt build on real data (silver + gold + snapshots + tests)"
if (cd dbt && dbt build --profiles-dir . > "../$LOG/dbt_build.log" 2>&1); then
  grep -E "Done\." "$LOG/dbt_build.log" | tail -1
else
  grep -E "Done\.|ERROR|FAIL" "$LOG/dbt_build.log" | tail -15; echo "dbt build failed -> see $LOG/dbt_build.log"; exit 1
fi

step "3/4 Train models (MLflow) and export web snapshots"
python - << 'PY' 2> "$LOG/ml.log"
import sys
sys.path.insert(0, "ml")
from titan_ml import body_fat, export, phenotypes
card = body_fat.run()
m, g = card["metrics"], card["gate"]
print(f"   body-fat model: MAE {m['mae']:.2f} pts vs RFM baseline {m['baseline_mae']:.2f} | R2 {m['r2']:.3f} | "
      f"10-90% band covers {m['interval_coverage']:.0%} | train {m['n_train']:,} / test {m['n_test']:,} | "
      f"promoted={g['promoted']}")
ph = phenotypes.run()
print("   phenotypes: " + ", ".join(f"{p['label']} ({p['population_share']:.0%})" for p in ph["phenotypes"]))
meta = export.run()
print("   snapshots: " + ", ".join(f"{k}={v}" for k, v in meta["files"].items()))
PY

step "4/4 Summary"
python - << 'PY'
import os, duckdb
con = duckdb.connect(os.environ["TITAN_DUCKDB_PATH"], read_only=True)
q = lambda s: con.execute(s).fetchall()
dq = con.execute("select * from silver.dq_off_quality_summary").df().iloc[0].to_dict()
print(f"   powder feed quality: {dq['records']:,} records -> {dq['accepted']:,} accepted | quarantined: "
      f"protein range {dq['rejected_protein_range']}, macros {dq['rejected_macros']}, no name {dq['rejected_missing_name']} | "
      f"nulled: energy {dq['energy_values_nulled']}, package {dq['package_sizes_nulled']}, serving {dq['serving_sizes_nulled']}")
print(f"   powders in scorecard: {q('select count(*) from gold.fct_protein_powders')[0][0]:,}")
print("   certification:", dict(q("select certification_status, count(*) from gold.fct_protein_powders group by 1")))
print("   with price:", q("select count(cost_per_25g_protein_eur) from gold.fct_protein_powders")[0][0])
print("   score quartiles:", q("select quantile_cont(titan_score, [0.25, 0.5, 0.75]) from gold.fct_protein_powders")[0][0])
print("   top protein types:", q("select protein_type, products, avg_titan_score from gold.agg_powder_market order by products desc limit 5"))
print(f"   NHANES adults with DXA: {q('select count(*) from silver.stg_nhanes_participants')[0][0]:,}")
print(f"   foods: {q('select count(*) from gold.fct_food_protein_sources')[0][0]:,} | "
      f"exercises: {q('select count(*) from gold.dim_exercise')[0][0]:,}")
PY
printf '\nDone. Preview the app: cd web && npm ci && npm run dev  ->  http://localhost:5173/titan/\n'
