from app.ai.rag.chunker import KnowledgeChunk
from app.ai.retrieval.live_search import is_reliable_evidence_url


def _chunk_provenance(chunk: KnowledgeChunk) -> str:
    return "live_search" if chunk.id.startswith("live-") else "curated"


def validate_citations(
    plan: dict,
    retrieved: list[KnowledgeChunk],
) -> dict:
    """Strip any citation URLs not present in the retrieved chunks."""
    allowed = {
        c.source_url: c
        for c in retrieved
        if is_reliable_evidence_url(c.source_url)
    }
    validated_actions = []
    for idx, action in enumerate(plan.get("actions", [])):
        url = action.get("source_url")
        chunk = allowed.get(url) if isinstance(url, str) else None
        sources = (
            [
                {
                    "id": chunk.id,
                    "source_id": chunk.id,
                    "title": chunk.source_title,
                    "url": chunk.source_url,
                    "excerpt": chunk.content[:180],
                    "snippet": chunk.content[:180],
                    "provenance": _chunk_provenance(chunk),
                }
            ]
            if chunk
            else []
        )
        validated_actions.append(
            {
                "id": str(idx + 1),
                "title": str(action.get("title", "")).strip(),
                "completed": False,
                "explanation": str(action.get("explanation", "")).strip(),
                "sources": sources,
            }
        )

    return {
        "title": str(plan.get("title", "Recovery Plan")).strip(),
        "summary": str(plan.get("summary", "")).strip(),
        "actions": [a for a in validated_actions if a["title"]],
    }


def validate_follow_up_citations(
    raw: dict,
    retrieved: list[KnowledgeChunk],
) -> dict:
    """Validate follow-up citations against retrieved chunks."""
    allowed = {
        c.source_url: c
        for c in retrieved
        if is_reliable_evidence_url(c.source_url)
    }
    sources = []
    seen: set[str] = set()
    for url in raw.get("cited_urls", []):
        if isinstance(url, str) and url in allowed and url not in seen:
            chunk = allowed[url]
            seen.add(url)
            sources.append(
                {
                    "id": chunk.id,
                    "source_id": chunk.id,
                    "title": chunk.source_title,
                    "url": chunk.source_url,
                    "excerpt": chunk.content[:180],
                    "snippet": chunk.content[:180],
                    "provenance": _chunk_provenance(chunk),
                }
            )
    return {
        "answer": str(raw.get("answer", "")).strip(),
        "sources": sources,
    }
