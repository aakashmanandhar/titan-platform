<div align="center">

# Titan

**AI-powered health & fitness data platform**

Protein-powder intelligence · body-composition ML · evidence-grounded AI coach

[Live app](https://aakashmanandhar.tech/titan) · [Architecture](docs/architecture) · [Decisions](docs/adr)

</div>

---

> **Status:** platform, pipeline, ML, RAG, MCP, API and web app built; first production data load pending.

## What it does
- **Protein Powder Scorecard**: ranks powders on cost per 25 g protein, protein density, added sugar,
  ingredient red flags and third-party certification (NSF Certified for Sport, Informed Sport).
- **Body-composition estimator**: ML model trained on CDC NHANES DXA scans, shown next to BMI so
  users can see where BMI misleads.
- **Program recommender + transformation simulator**: fat-loss / recomposition / muscle-gain plans,
  with an energy-balance projection animated week by week.
- **Diet planner**: macro-targeted meal plans from USDA FoodData Central foods.
- **AI coach (RAG)**: answers grounded in public-domain nutrition sources, with citations.
- **MCP server**: Titan's data and tools available to any MCP client.

## Architecture (summary)
| Layer | Stack |
|---|---|
| Lakehouse | Databricks Free Edition · Delta Lake · Unity Catalog (dev `titan_dev`, prod `titan`) |
| Transform | dbt (Databricks in prod, DuckDB locally and in CI) · medallion + star schema · contracts · snapshots |
| Orchestration | Dagster software-defined assets, schedules, sensors |
| DataOps | GitHub Actions CI/CD · Elementary observability · pre-commit |
| Security | Least-privilege UC grants (Terraform) · gitleaks · Trivy · ruff/bandit · no secrets in git · GDPR-by-design |
| ML | scikit-learn / XGBoost · MLflow tracking, registry, promotion gate |
| AI | Gemini · RAG on pgvector (hybrid search + rerank) · guardrails · RAG evals in CI · MLflow Tracing |
| Agents / MCP | Self-healing pipeline agent · FastMCP server |
| Serving | Gold JSON snapshots + stateless FastAPI |
| Web | React (Vite) · mobile-first app shell |
| Infra | Terraform · Docker · nginx on a VPS |

## Run it locally

```bash
cp .env.example .env                                   # TITAN_ENGINE=duckdb needs no credentials
pip install -e "orchestration[dev]" -r ml/requirements.txt -r rag/requirements.txt -r api/requirements.txt
dagster dev -m titan_orchestration.definitions         # materialise "titan_full_refresh"
uvicorn titan_api.main:app --app-dir api --port 8000   # API
cd web && npm ci && npm run dev                        # http://localhost:5173/titan/
```

Full local refresh on real data (ingest, dbt build, models, web snapshots, summary):

```bash
scripts/local_refresh.sh            # add --skip-ingest to rebuild from the last bronze snapshots
```

Outputs go to two places: `web/public/data/` holds the snapshots the browser loads (published with the app), and
`data/serving/` holds server-only files such as the full product table read by the API, the coach and the MCP server.

CI-style run without network or credentials (synthetic fixtures):

```bash
cd dbt && TITAN_LAKE_DIR=../tests/fixtures/lake dbt build --profiles-dir . && cd .. && pytest -q
python rag/evals/run_evals.py --min-hit-rate 0.8
```

## Repository layout
```
orchestration/   Dagster assets, schedules, sensors
dbt/             silver + gold models, tests, contracts, snapshots
ml/              model training (MLflow)
rag/             knowledge-base ingestion, retrieval, evals
agents/          self-healing pipeline agent
mcp_server/      Titan MCP server
api/             stateless FastAPI
web/             React app
infra/           Terraform (Unity Catalog) + Docker
docs/            architecture + ADRs
tests/           unit / integration tests
```

## Data sources
Open Food Facts (ODbL) · CDC NHANES (public domain) · wger (CC-BY-SA) · USDA FoodData Central (public
domain) · NSF Certified for Sport / Informed Sport public directories · NIH ODS fact sheets.

## Disclaimer
Titan is an educational portfolio project, not medical advice. Consult a qualified professional
before changing diet or training, especially with a medical condition, during pregnancy or under 18.

## License
MIT © Aakash Manandhar
