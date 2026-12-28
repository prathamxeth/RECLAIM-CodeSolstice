import json
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class KnowledgeChunk:
    id: str
    scenario: str
    source_title: str
    publisher: str
    source_url: str
    retrieved_at: str
    content: str


def load_curated_chunks(knowledge_dir: Path | None = None) -> list[KnowledgeChunk]:
    """Load and chunk curated knowledge files while preserving source metadata."""
    base = knowledge_dir or Path(__file__).resolve().parents[4] / "knowledge" / "raw"
    chunks: list[KnowledgeChunk] = []
    if not base.exists():
        return chunks

    for json_file in sorted(base.glob("*.json")):
        with json_file.open("r", encoding="utf-8") as f:
            records = json.load(f)
        for idx, rec in enumerate(records):
            chunks.append(
                KnowledgeChunk(
                    id=f"{json_file.stem}-{idx}",
                    scenario=rec["scenario"],
                    source_title=rec["source_title"],
                    publisher=rec["publisher"],
                    source_url=rec["source_url"],
                    retrieved_at=rec["retrieved_at"],
                    content=rec["content"],
                )
            )
    return chunks
