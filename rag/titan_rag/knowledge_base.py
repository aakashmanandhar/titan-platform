"""Knowledge base facade: ingest documents, retrieve with hybrid search, trace every call."""

from __future__ import annotations

import os

from .chunking import Chunk, Document, chunk_document
from .embeddings import Embedder, get_embedder
from .store import Hit, MemoryStore, PgVectorStore


def _no_trace(*a, **k):
    return (lambda f: f) if not a or not callable(a[0]) else a[0]


# MLflow Tracing: spans for retrieval and generation in development and evals. Off in production
# (TITAN_TRACING=0): traces would hold users' questions, and the API promises to store nothing.
if os.getenv("TITAN_TRACING", "1") == "0":
    trace = _no_trace
else:
    try:
        import mlflow

        trace = mlflow.trace
    except Exception:  # pragma: no cover - MLflow absent
        trace = _no_trace


class KnowledgeBase:
    def __init__(self, embedder: Embedder | None = None, store=None):
        self.embedder = embedder or get_embedder()
        if store is None:
            dsn = os.getenv("TITAN_PG_DSN")
            store = PgVectorStore(dsn, dim=int(os.getenv("TITAN_EMBED_DIM", "768"))) if dsn else MemoryStore()
        self.store = store

    def ingest(self, docs: list[Document]) -> int:
        chunks: list[Chunk] = [c for d in docs for c in chunk_document(d)]
        vectors = self.embedder.embed([f"{c.title} | {c.section}\n{c.content}" for c in chunks])
        return self.store.upsert(chunks, vectors)

    @trace(span_type="RETRIEVER")
    def retrieve(self, query: str, k: int = 5) -> list[Hit]:
        qv = self.embedder.embed([query], task="RETRIEVAL_QUERY")[0]
        return self.store.search(query, qv, k=k)
