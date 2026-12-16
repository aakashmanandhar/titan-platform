"""Knowledge-base sources. Only public-domain or project-owned content is ingested.

- NIH Office of Dietary Supplements fact sheets (US government work, public domain), via the ODS API.
- Titan's own methodology notes in rag/knowledge/*.md (how scores, models and certifications work).
"""

from __future__ import annotations

from pathlib import Path

import requests
from bs4 import BeautifulSoup

from .chunking import Document

KNOWLEDGE_DIR = Path(__file__).resolve().parents[1] / "knowledge"
ODS_API = "https://ods.od.nih.gov/api/index.aspx"
ODS_FACT_SHEETS = [
    "ExerciseAndAthleticPerformance", "WeightLoss", "VitaminD", "Calcium", "Iron", "Magnesium",
    "Omega3FattyAcids", "VitaminB12", "Zinc", "Potassium",
]
USER_AGENT = "TitanPlatform/0.1 (+https://aakashmanandhar.tech/titan)"


def load_local_knowledge(directory: Path = KNOWLEDGE_DIR) -> list[Document]:
    docs = []
    for path in sorted(directory.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        title = next((ln.lstrip("# ").strip() for ln in text.splitlines() if ln.startswith("# ")), path.stem)
        docs.append(Document(
            doc_id=f"titan:{path.stem}", title=title, text=text, license="MIT (project documentation)",
            source_url=f"https://github.com/aakashmanandhar/titan-platform/blob/main/rag/knowledge/{path.name}",
        ))
    return docs


def _ods_xml_to_markdown(xml: str) -> tuple[str, str]:
    soup = BeautifulSoup(xml, "lxml-xml")
    title = (soup.find("Title").get_text(strip=True) if soup.find("Title") else "NIH ODS fact sheet")
    content = soup.find("Content")
    html = BeautifulSoup(content.get_text() if content else xml, "lxml")
    lines = []
    for el in html.find_all(["h1", "h2", "h3", "h4", "p", "li"]):
        txt = el.get_text(" ", strip=True)
        if not txt:
            continue
        if el.name in {"h1", "h2", "h3", "h4"}:
            lines.append("\n" + "#" * int(el.name[1]) + " " + txt + "\n")
        elif el.name == "li":
            lines.append(f"- {txt}")
        else:
            lines.append(txt + "\n")
    return title, "\n".join(lines)


def fetch_ods_fact_sheets(
    names: list[str] = ODS_FACT_SHEETS, reading_level: str = "HealthProfessional"
) -> list[Document]:
    docs, session = [], requests.Session()
    session.headers["User-Agent"] = USER_AGENT
    for name in names:
        resp = session.get(ODS_API, params={"resourcename": name, "readinglevel": reading_level,
                                            "outputformat": "XML"}, timeout=60)
        resp.raise_for_status()
        title, text = _ods_xml_to_markdown(resp.text)
        docs.append(Document(
            doc_id=f"ods:{name}", title=title, text=text, license="Public domain (U.S. Government work)",
            source_url=f"https://ods.od.nih.gov/factsheets/{name}-{reading_level}/",
        ))
    return docs
