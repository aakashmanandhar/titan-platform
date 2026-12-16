"""Knowledge-base asset: fetch public-domain sources, chunk, embed and upsert into pgvector."""

import sys

from dagster import AssetExecutionContext, MaterializeResult, MetadataValue, asset

from ..config import REPO_ROOT

sys.path.insert(0, str(REPO_ROOT / "rag"))

from titan_rag.corpus import fetch_ods_fact_sheets, load_local_knowledge  # noqa: E402
from titan_rag.knowledge_base import KnowledgeBase  # noqa: E402


@asset(group_name="rag", compute_kind="pgvector",
       description="NIH ODS fact sheets + Titan methodology notes, embedded into pgvector.")
def rag_knowledge_base(context: AssetExecutionContext) -> MaterializeResult:
    docs = load_local_knowledge()
    try:
        docs += fetch_ods_fact_sheets()
    except Exception as exc:  # the local notes still make a usable knowledge base
        context.log.warning(f"ODS fetch failed, ingesting local notes only: {exc}")
    kb = KnowledgeBase()
    n = kb.ingest(docs)
    return MaterializeResult(metadata={
        "documents": len(docs), "chunks": n, "embedder": kb.embedder.name,
        "store": type(kb.store).__name__,
        "sources": MetadataValue.json(sorted({d.source_url for d in docs})),
    })
