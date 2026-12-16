# ML

| Model | What it does | How it is checked |
|---|---|---|
| `body_fat.py` | Body-fat % from sex, age, height, weight, waist. Gradient-boosted trees + 10th/90th quantile models for an uncertainty band. Trained on NHANES DXA. | Held-out MAE/RMSE/R², interval coverage, must beat the RFM formula baseline; MLflow registry with `champion` / `challenger` aliases |
| `phenotypes.py` | k-means body-composition phenotypes → recommended program focus | Clusters named from centroid content, never by id |
| `powder_neighbors.py` | "Similar but better value" alternatives for each powder | Diet constraint (vegan) weighted strongly |
| `energy_balance.py` | Week-by-week projection of weight, fat and lean mass (Hall 2011 / Forbes) with safety floors | Unit tests; mirrored in the web app |
| `export.py` | Gold + ML outputs → validated, atomically swapped JSON snapshots for the site | Empty or malformed snapshots are refused |

Tracking defaults to a local SQLite MLflow store (`data/artifacts/mlflow.db`); set
`MLFLOW_TRACKING_URI=databricks` and `TITAN_BODY_FAT_MODEL_NAME=titan.ml.body_fat_estimator` to use
Databricks MLflow with the Unity Catalog model registry.
