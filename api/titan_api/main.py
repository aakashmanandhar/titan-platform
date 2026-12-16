"""Titan API: stateless predictions and the opt-in coach.

Privacy: no database, no request-body logging, no cookies. Every request is computed and forgotten.
"""

from __future__ import annotations

import json
import logging
import os
import sys
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .schemas import BodyFatOut, BodyInput, CoachInput, PhenotypeInput, PlanInput
from .security import SecurityMiddleware

REPO_ROOT = Path(__file__).resolve().parents[2]
for pkg in ("ml", "rag"):
    sys.path.insert(0, str(REPO_ROOT / pkg))

from titan_ml import body_fat, phenotypes  # noqa: E402
from titan_ml import energy_balance as eb  # noqa: E402

ARTIFACT_DIR = Path(os.getenv("TITAN_ARTIFACT_DIR", REPO_ROOT / "data" / "artifacts"))
logging.getLogger("uvicorn.access").disabled = True     # no access logs: nothing about users is written

app = FastAPI(
    title="Titan API",
    version="0.1.0",
    description="Stateless body-composition predictions, plans and the opt-in AI coach. Stores nothing.",
    root_path=os.getenv("TITAN_API_ROOT_PATH", ""),
    docs_url="/docs",
    redoc_url=None,
)
app.add_middleware(SecurityMiddleware, salt=os.getenv("TITAN_RATE_LIMIT_SALT", "titan"))
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o for o in os.getenv("TITAN_CORS_ORIGINS", "https://aakashmanandhar.tech,"
                                        "http://localhost:5173").split(",") if o],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
    allow_credentials=False,
)


@lru_cache(maxsize=1)
def _models():
    path = ARTIFACT_DIR / "body_fat_models.joblib"
    if not path.exists():
        return None
    import joblib

    return joblib.load(path)  # noqa: S301 - artifact produced by our own training pipeline, never user input


@lru_cache(maxsize=1)
def _phenotypes():
    path = ARTIFACT_DIR / "phenotypes.json"
    return json.loads(path.read_text()) if path.exists() else None


def _bmi_category(bmi: float) -> str:
    return ("underweight" if bmi < 18.5 else "healthy" if bmi < 25 else "overweight" if bmi < 30 else "obesity")


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "body_fat_model": _models() is not None, "phenotypes": _phenotypes() is not None}


@app.post("/v1/body-fat", response_model=BodyFatOut)
def estimate_body_fat(body: BodyInput) -> BodyFatOut:
    bmi = body.weight_kg / (body.height_cm / 100) ** 2
    row = {"is_male": int(body.sex == "male"), "age_years": body.age, "height_cm": body.height_cm,
           "weight_kg": body.weight_kg, "waist_cm": body.waist_cm}
    models = _models()
    if models is not None:
        pred, method = body_fat.predict(models, row), "NHANES-trained gradient boosting (10-90% band)"
    else:
        import pandas as pd

        v = float(body_fat.rfm(pd.DataFrame([row]))[0])
        pred, method = {"body_fat_pct": round(v, 1), "low": round(v - 4, 1), "high": round(v + 4, 1)}, "RFM formula"
    return BodyFatOut(**pred, bmi=round(bmi, 1), bmi_category=_bmi_category(bmi),
                      waist_to_height=round(body.waist_cm / body.height_cm, 3), method=method,
                      note="Estimate for adults 18-59; not a medical measurement.")


@app.post("/v1/plan")
def plan(body: PlanInput) -> dict:
    p = eb.Person(body.sex, body.age, body.height_cm, body.weight_kg, body.body_fat_pct, body.activity)
    targets = eb.plan_calories(p, body.goal)
    try:
        weeks = eb.project(p, targets["daily_kcal"], weeks=body.weeks,
                           resistance_training=body.resistance_training,
                           protein_g_per_kg=targets["protein_g_per_kg"])
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"targets": targets, "projection": weeks,
            "assumptions": "Mifflin-St Jeor RMR, Hall (2011) energy balance, Forbes partitioning."}


@app.post("/v1/phenotype")
def phenotype(body: PhenotypeInput) -> dict:
    model = _phenotypes()
    if model is None:
        raise HTTPException(status_code=503, detail="Phenotype model not available yet")
    lean = body.weight_kg * (1 - body.body_fat_pct / 100)
    return phenotypes.assign(model, int(body.sex == "male"), body.body_fat_pct, lean, body.height_cm, body.waist_cm)


@lru_cache(maxsize=1)
def _coach():
    from titan_rag.coach import Coach
    from titan_rag.corpus import load_local_knowledge
    from titan_rag.knowledge_base import KnowledgeBase

    kb = KnowledgeBase()
    if not os.getenv("TITAN_PG_DSN"):
        kb.ingest(load_local_knowledge())
    return Coach(kb)


@app.post("/v1/coach")
def coach(body: CoachInput) -> dict:
    q = body.question
    if body.context:   # only whitelisted, non-identifying numbers are passed on
        allowed = {k: body.context[k] for k in ("goal", "daily_kcal", "protein_g", "diet") if k in body.context}
        q = f"{q}\n\n(My plan: {json.dumps(allowed)})"
    ans = _coach().ask(q)
    return {"answer": ans.answer, "citations": [
        {k: c[k] for k in ("n", "title", "section", "source_url")} for c in ans.citations],
        "tools_used": ans.tool_calls, "flags": ans.flags, "mode": ans.mode}
