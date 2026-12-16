"""Embeddings: Gemini in production, a deterministic hashing embedder for CI/offline runs.

The hashing embedder is not semantic, but it is stable and dependency-free, which lets CI run the
full retrieval pipeline and the retrieval evals without an API key.
"""

from __future__ import annotations

import hashlib
import os
import re
from typing import Protocol

import numpy as np

DIM = int(os.getenv("TITAN_EMBED_DIM", "768"))
TOKEN = re.compile(r"[a-z0-9]+")


class Embedder(Protocol):
    name: str

    def embed(self, texts: list[str], task: str = "RETRIEVAL_DOCUMENT") -> np.ndarray: ...


class HashingEmbedder:
    name = "hashing-v1"

    def embed(self, texts: list[str], task: str = "RETRIEVAL_DOCUMENT") -> np.ndarray:
        out = np.zeros((len(texts), DIM), dtype=np.float32)
        for i, t in enumerate(texts):
            toks = TOKEN.findall(t.lower())
            for tok in toks + [f"{a}_{b}" for a, b in zip(toks, toks[1:], strict=False)]:
                h = int(hashlib.md5(tok.encode(), usedforsecurity=False).hexdigest(), 16)
                out[i, h % DIM] += 1.0 if (h >> 1) % 2 else -1.0
        norms = np.linalg.norm(out, axis=1, keepdims=True)
        return out / np.where(norms == 0, 1, norms)


class GeminiEmbedder:
    name = "gemini-embedding-001"

    def __init__(self, api_key: str | None = None):
        from google import genai

        self._client = genai.Client(api_key=api_key or os.environ["GEMINI_API_KEY"])

    def embed(self, texts: list[str], task: str = "RETRIEVAL_DOCUMENT") -> np.ndarray:
        from google.genai import types

        vecs = []
        for i in range(0, len(texts), 64):
            res = self._client.models.embed_content(
                model=self.name, contents=texts[i:i + 64],
                config=types.EmbedContentConfig(task_type=task, output_dimensionality=DIM),
            )
            vecs.extend(e.values for e in res.embeddings)
        arr = np.asarray(vecs, dtype=np.float32)
        return arr / np.linalg.norm(arr, axis=1, keepdims=True)


def get_embedder() -> Embedder:
    if os.getenv("GEMINI_API_KEY") and os.getenv("TITAN_EMBEDDER", "gemini") == "gemini":
        return GeminiEmbedder()
    return HashingEmbedder()
