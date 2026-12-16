"""Hybrid retrieval: dense vectors + keyword search, fused with Reciprocal Rank Fusion (RRF).

Dense search finds paraphrases; keyword search finds exact terms (product names, nutrient names,
'NSF'). RRF combines both rankings without having to calibrate their scores against each other.

- PgVectorStore: Postgres + pgvector (HNSW cosine index) + built-in full-text search. Production.
- MemoryStore:   numpy + BM25, same interface. CI and tests.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import asdict, dataclass

import numpy as np

from .chunking import Chunk

RRF_K = 60
TOKEN = re.compile(r"[a-z0-9]+")


@dataclass
class Hit:
    chunk: Chunk
    score: float
    dense_rank: int | None
    keyword_rank: int | None


def rrf(rankings: list[list[str]], k: int = RRF_K) -> dict[str, float]:
    scores: dict[str, float] = {}
    for ranking in rankings:
        for rank, cid in enumerate(ranking, start=1):
            scores[cid] = scores.get(cid, 0.0) + 1.0 / (k + rank)
    return scores


class MemoryStore:
    def __init__(self):
        self.chunks: list[Chunk] = []
        self.vectors: np.ndarray | None = None
        self._tf: list[Counter] = []
        self._df: Counter = Counter()

    def upsert(self, chunks: list[Chunk], vectors: np.ndarray) -> int:
        self.chunks, self.vectors = list(chunks), vectors.astype(np.float32)
        self._tf = [Counter(TOKEN.findall((c.section + " " + c.content).lower())) for c in chunks]
        self._df = Counter(t for tf in self._tf for t in tf)
        return len(chunks)

    def _bm25(self, query: str, top: int, k1: float = 1.5, b: float = 0.75) -> list[int]:
        q = TOKEN.findall(query.lower())
        n = len(self._tf)
        avgdl = sum(sum(tf.values()) for tf in self._tf) / max(n, 1)
        scores = []
        for i, tf in enumerate(self._tf):
            dl, s = sum(tf.values()), 0.0
            for t in q:
                if t in tf:
                    idf = math.log(1 + (n - self._df[t] + 0.5) / (self._df[t] + 0.5))
                    s += idf * tf[t] * (k1 + 1) / (tf[t] + k1 * (1 - b + b * dl / avgdl))
            scores.append((s, i))
        return [i for s, i in sorted(scores, reverse=True)[:top] if s > 0]

    def search(self, query: str, query_vec: np.ndarray, k: int = 5, candidates: int = 30) -> list[Hit]:
        if not self.chunks:
            return []
        sims = self.vectors @ query_vec
        dense = [int(i) for i in np.argsort(-sims)[:candidates]]
        keyword = self._bm25(query, candidates)
        ids = lambda idx: [self.chunks[i].chunk_id for i in idx]  # noqa: E731
        fused = rrf([ids(dense), ids(keyword)])
        by_id = {c.chunk_id: (i, c) for i, c in enumerate(self.chunks)}
        dense_pos = {cid: r for r, cid in enumerate(ids(dense), 1)}
        kw_pos = {cid: r for r, cid in enumerate(ids(keyword), 1)}
        top = sorted(fused.items(), key=lambda kv: -kv[1])[:k]
        return [Hit(by_id[cid][1], s, dense_pos.get(cid), kw_pos.get(cid)) for cid, s in top]


class PgVectorStore:
    """Postgres + pgvector. Schema is created idempotently; documents are upserted by chunk id."""

    def __init__(self, dsn: str, dim: int):
        import psycopg
        from pgvector.psycopg import register_vector

        self._conn = psycopg.connect(dsn, autocommit=True)
        self._conn.execute("CREATE EXTENSION IF NOT EXISTS vector")
        register_vector(self._conn)
        self._conn.execute(f"""
            CREATE TABLE IF NOT EXISTS rag_chunks (
                chunk_id   text PRIMARY KEY,
                doc_id     text NOT NULL,
                title      text NOT NULL,
                section    text NOT NULL,
                source_url text NOT NULL,
                license    text NOT NULL,
                content    text NOT NULL,
                embedding  vector({int(dim)}) NOT NULL,
                tsv        tsvector GENERATED ALWAYS AS
                           (to_tsvector('english', section || ' ' || content)) STORED,
                updated_at timestamptz NOT NULL DEFAULT now()
            )""")
        self._conn.execute("CREATE INDEX IF NOT EXISTS rag_chunks_hnsw ON rag_chunks "
                           "USING hnsw (embedding vector_cosine_ops)")
        self._conn.execute("CREATE INDEX IF NOT EXISTS rag_chunks_tsv ON rag_chunks USING gin (tsv)")

    def upsert(self, chunks: list[Chunk], vectors: np.ndarray) -> int:
        with self._conn.cursor() as cur:
            for c, v in zip(chunks, vectors, strict=True):
                cur.execute("""
                    INSERT INTO rag_chunks (chunk_id, doc_id, title, section, source_url, license, content, embedding)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (chunk_id) DO UPDATE SET embedding = EXCLUDED.embedding, updated_at = now()
                """, (c.chunk_id, c.doc_id, c.title, c.section, c.source_url, c.license, c.content, v))
            # remove chunks of re-ingested documents that no longer exist
            doc_ids = sorted({c.doc_id for c in chunks})
            cur.execute("DELETE FROM rag_chunks WHERE doc_id = ANY(%s) AND NOT (chunk_id = ANY(%s))",
                        (doc_ids, [c.chunk_id for c in chunks]))
        return len(chunks)

    def search(self, query: str, query_vec: np.ndarray, k: int = 5, candidates: int = 30) -> list[Hit]:
        sql = """
        WITH dense AS (
            SELECT chunk_id, row_number() OVER (ORDER BY embedding <=> %(v)s) AS r
            FROM rag_chunks ORDER BY embedding <=> %(v)s LIMIT %(n)s
        ), kw AS (
            SELECT chunk_id, row_number() OVER (ORDER BY ts_rank_cd(tsv, q) DESC) AS r
            FROM rag_chunks, websearch_to_tsquery('english', %(q)s) q
            WHERE tsv @@ q ORDER BY ts_rank_cd(tsv, q) DESC LIMIT %(n)s
        )
        SELECT c.chunk_id, c.doc_id, c.title, c.section, c.source_url, c.content, c.license,
               coalesce(1.0 / (%(k)s + d.r), 0) + coalesce(1.0 / (%(k)s + kw.r), 0) AS score, d.r, kw.r
        FROM rag_chunks c
        LEFT JOIN dense d USING (chunk_id)
        LEFT JOIN kw USING (chunk_id)
        WHERE d.r IS NOT NULL OR kw.r IS NOT NULL
        ORDER BY score DESC LIMIT %(top)s
        """
        rows = self._conn.execute(sql, {"v": query_vec, "n": candidates, "q": query, "k": RRF_K,
                                        "top": k}).fetchall()
        return [Hit(Chunk(r[0], r[1], r[2], r[3], r[4], r[5], r[6]), float(r[7]), r[8], r[9]) for r in rows]


def hit_to_dict(h: Hit) -> dict:
    d = asdict(h.chunk)
    d.update(score=round(h.score, 5), dense_rank=h.dense_rank, keyword_rank=h.keyword_rank)
    return d
