import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
for pkg in ("orchestration", "ml", "rag", "api", "agents", "mcp_server"):  # noqa: B007
    p = ROOT / pkg
    if p.exists() and str(p) not in sys.path:
        sys.path.insert(0, str(p))
sys.path.insert(0, str(ROOT))
