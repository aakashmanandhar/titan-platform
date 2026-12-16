"""Titan MCP server: Titan's data and calculators as Model Context Protocol tools.

Any MCP client (Claude Desktop, IDEs, agents) can search the protein-powder scorecard, check
certifications, compute targets and projections, and query the knowledge base with citations.

    python -m titan_mcp.server                         # stdio (local clients)
    TITAN_MCP_TRANSPORT=streamable-http python -m titan_mcp.server   # remote, behind nginx

Read-only by design: no tool writes data or calls external services except the optional coach.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from mcp.server.mcpserver import MCPServer

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "rag"))
sys.path.insert(0, str(REPO_ROOT / "ml"))

from titan_rag import tools  # noqa: E402
from titan_rag.corpus import load_local_knowledge  # noqa: E402
from titan_rag.knowledge_base import KnowledgeBase  # noqa: E402
from titan_rag.store import hit_to_dict  # noqa: E402

mcp = MCPServer(
    name="titan",
    title="Titan health & fitness data",
    instructions=(
        "Tools for evidence-based nutrition: protein-powder scorecard, certification checks, calorie and "
        "protein targets, body-composition projections and a cited knowledge base. Numbers come from "
        "Titan's models and data; present them as estimates, not medical advice."
    ),
    website_url="https://aakashmanandhar.tech/titan",
    version="0.1.0",
)

_kb: KnowledgeBase | None = None


def _knowledge_base() -> KnowledgeBase:
    global _kb
    if _kb is None:
        _kb = KnowledgeBase()
        if not os.getenv("TITAN_PG_DSN"):          # in-memory store: index the local notes on first use
            _kb.ingest(load_local_knowledge())
    return _kb


@mcp.tool(description="Search the protein-powder scorecard by text and filters; sorted by Titan Score.")
def search_powders(query: str = "", vegan_only: bool = False, certified_only: bool = False,
                   max_cost_per_25g_eur: float | None = None, limit: int = 5) -> list[dict]:
    return tools.search_powders(query, vegan_only, certified_only, max_cost_per_25g_eur, limit)


@mcp.tool(description="Certification status for a product barcode and where to verify its lot.")
def check_certification(product_code: str) -> dict:
    return tools.check_certification(product_code)


@mcp.tool(description="Daily calorie/protein targets plus a week-by-week fat and lean mass projection.")
def calculate_targets(sex: str, age: int, height_cm: float, weight_kg: float, body_fat_pct: float,
                      activity: str = "light", goal: str = "fat_loss", weeks: int = 12) -> dict:
    return tools.calculate_targets(sex, age, height_cm, weight_kg, body_fat_pct, activity, goal, weeks)


@mcp.tool(description="Whole foods ranked by protein per 100 kcal (USDA FoodData Central).")
def protein_food_sources(origin: str | None = None, limit: int = 8) -> list[dict]:
    return tools.protein_food_sources(origin, limit)


@mcp.tool(description="Search Titan's knowledge base (NIH ODS fact sheets + methodology) with citations.")
def query_knowledge_base(question: str, k: int = 4) -> list[dict]:
    hits = _knowledge_base().retrieve(question, k=max(1, min(k, 10)))
    return [{key: h[key] for key in ("title", "section", "source_url", "content", "score")}
            for h in map(hit_to_dict, hits)]


@mcp.resource("titan://methodology/titan-score", name="Titan Score methodology", mime_type="text/markdown")
def titan_score_methodology() -> str:
    return (REPO_ROOT / "rag" / "knowledge" / "titan-score.md").read_text()


@mcp.prompt(name="compare_powders", description="Compare protein powders for a goal and budget.")
def compare_powders(goal: str = "muscle gain", budget_eur_per_25g: str = "1.50", vegan: str = "no") -> str:
    return (f"Use search_powders to find the best options for {goal} at or below EUR {budget_eur_per_25g} "
            f"per 25 g protein (vegan: {vegan}). Compare Titan Score, protein density, sugar and "
            "certification, call check_certification for the top pick, and explain the trade-offs briefly.")


def main() -> None:
    transport = os.getenv("TITAN_MCP_TRANSPORT", "stdio")
    if transport == "stdio":
        mcp.run("stdio")
    else:
        mcp.run(transport, host=os.getenv("TITAN_MCP_HOST", "127.0.0.1"), port=int(os.getenv("TITAN_MCP_PORT", "8765")))


if __name__ == "__main__":
    main()
