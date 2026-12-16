# RAG + AI coach

```
question ─▶ input guardrails ─▶ hybrid retrieval (pgvector HNSW + Postgres full-text, RRF fusion)
        ─▶ Gemini with tools (calculators, scorecard search, certification lookup) + numbered sources
        ─▶ output guardrails ─▶ answer with citations          (every step traced in MLflow)
```

| Piece | File | Notes |
|---|---|---|
| Corpus | `titan_rag/corpus.py` | NIH ODS fact sheets (public domain) + `knowledge/*.md` methodology notes |
| Chunking | `titan_rag/chunking.py` | Heading-aware, size-budgeted, overlapping chunks with stable ids |
| Embeddings | `titan_rag/embeddings.py` | `gemini-embedding-001` (768-d); deterministic hashing embedder for CI |
| Store | `titan_rag/store.py` | `PgVectorStore` (prod) and `MemoryStore` (tests), same interface |
| Tools | `titan_rag/tools.py` | Deterministic functions the LLM must use for numbers; shared with the MCP server |
| Guardrails | `titan_rag/guardrails.py` | PII redaction, prompt-injection refusal, crisis/eating-disorder routing, unsafe-calorie and link checks |
| Coach | `titan_rag/coach.py` | Function calling, citations, offline extractive fallback |
| Evals | `evals/run_evals.py` | Retrieval hit@k / MRR gate in CI; LLM-as-judge faithfulness when a key is present |
