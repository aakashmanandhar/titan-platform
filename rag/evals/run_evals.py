"""RAG evaluation.

Retrieval (always, runs in CI): hit@k and MRR on a labelled question set.
Generation (when GEMINI_API_KEY is set): LLM-as-judge faithfulness, i.e. is every claim in the
answer supported by the cited passages, scored 0-1. Results are logged to MLflow.

    python rag/evals/run_evals.py --min-hit-rate 0.8
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from titan_rag.corpus import load_local_knowledge  # noqa: E402
from titan_rag.knowledge_base import KnowledgeBase  # noqa: E402
from titan_rag.store import MemoryStore  # noqa: E402

HERE = Path(__file__).parent


def retrieval_eval(kb: KnowledgeBase, k: int = 3) -> dict:
    rows = [json.loads(line) for line in (HERE / "golden_retrieval.jsonl").read_text().splitlines() if line]
    hits, rr, misses = 0, 0.0, []
    for r in rows:
        docs = [h.chunk.doc_id for h in kb.retrieve(r["question"], k=k)]
        if r["expected_doc"] in docs:
            hits += 1
            rr += 1 / (docs.index(r["expected_doc"]) + 1)
        else:
            misses.append({"question": r["question"], "got": docs})
    return {"n": len(rows), f"hit_rate_at_{k}": hits / len(rows), "mrr": rr / len(rows), "misses": misses}


JUDGE = """You are grading a RAG answer. SOURCES are the only allowed evidence.
Return JSON {"faithfulness": <0..1>, "unsupported_claims": [..]} where faithfulness is the share
of factual claims in ANSWER that are supported by SOURCES."""


def faithfulness_eval(kb: KnowledgeBase, questions: list[str]) -> dict:
    from google import genai
    from google.genai import types
    from titan_rag.coach import Coach

    client, coach, scores = genai.Client(api_key=os.environ["GEMINI_API_KEY"]), Coach(kb), []
    for q in questions:
        ans = coach.ask(q)
        src = "\n".join(f"[{c['n']}] {c['content']}" for c in ans.citations)
        res = client.models.generate_content(
            model=os.getenv("TITAN_JUDGE_MODEL", "gemini-2.5-flash"),
            contents=f"SOURCES:\n{src}\n\nANSWER:\n{ans.answer}",
            config=types.GenerateContentConfig(system_instruction=JUDGE, response_mime_type="application/json",
                                               temperature=0),
        )
        scores.append(float(json.loads(res.text)["faithfulness"]))
    return {"faithfulness_mean": sum(scores) / len(scores), "n": len(scores)}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-hit-rate", type=float, default=0.8)
    ap.add_argument("--k", type=int, default=3)
    args = ap.parse_args()

    kb = KnowledgeBase(store=MemoryStore())
    kb.ingest(load_local_knowledge())
    report = {"embedder": kb.embedder.name, "retrieval": retrieval_eval(kb, args.k)}
    if os.getenv("GEMINI_API_KEY"):
        qs = [json.loads(x)["question"] for x in (HERE / "golden_retrieval.jsonl").read_text().splitlines()[:6]]
        report["generation"] = faithfulness_eval(kb, qs)

    try:
        import mlflow

        mlflow.set_experiment("titan-rag-evals")
        with mlflow.start_run():
            mlflow.log_param("embedder", report["embedder"])
            mlflow.log_metric("hit_rate", report["retrieval"][f"hit_rate_at_{args.k}"])
            mlflow.log_metric("mrr", report["retrieval"]["mrr"])
            if "generation" in report:
                mlflow.log_metric("faithfulness", report["generation"]["faithfulness_mean"])
    except Exception as exc:  # tracking is best-effort for evals
        print(f"MLflow logging skipped: {exc}")

    print(json.dumps(report, indent=2))
    ok = report["retrieval"][f"hit_rate_at_{args.k}"] >= args.min_hit_rate
    print("RETRIEVAL EVAL", "PASSED" if ok else "FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
