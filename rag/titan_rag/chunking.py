"""Heading-aware chunking: split on section headings first, then pack paragraphs to a size budget
with a small overlap, so every chunk keeps its section title as context."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field

HEADING = re.compile(r"^(#{1,4})\s+(.*)$", re.M)


@dataclass
class Document:
    doc_id: str
    title: str
    source_url: str
    text: str
    license: str = "public domain"
    metadata: dict = field(default_factory=dict)


@dataclass
class Chunk:
    chunk_id: str
    doc_id: str
    title: str
    section: str
    source_url: str
    content: str
    license: str


def _sections(text: str) -> list[tuple[str, str]]:
    parts, last, heading = [], 0, ""
    for m in HEADING.finditer(text):
        if m.start() > last:
            parts.append((heading, text[last:m.start()]))
        heading, last = m.group(2).strip(), m.end()
    parts.append((heading, text[last:]))
    return [(h, b.strip()) for h, b in parts if b.strip()]


def chunk_document(doc: Document, max_chars: int = 1800, overlap_chars: int = 200) -> list[Chunk]:
    chunks: list[Chunk] = []
    for section, body in _sections(doc.text):
        paras = [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
        buf = ""
        for para in paras:
            if buf and len(buf) + len(para) > max_chars:
                chunks.append(_make(doc, section, buf, len(chunks)))
                buf = buf[-overlap_chars:] + "\n\n" + para
            else:
                buf = f"{buf}\n\n{para}" if buf else para
        if buf:
            chunks.append(_make(doc, section, buf, len(chunks)))
    return chunks


def _make(doc: Document, section: str, content: str, position: int) -> Chunk:
    cid = hashlib.sha256(f"{doc.doc_id}|{position}|{section}|{content}".encode()).hexdigest()[:16]
    return Chunk(cid, doc.doc_id, doc.title, section or doc.title, doc.source_url, content.strip(), doc.license)
