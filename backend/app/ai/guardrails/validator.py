from app.ai.rag.chunker import KnowledgeChunk


def validate_citations(
    plan: dict,
    retrieved: list[KnowledgeChunk],
) -> dict:
    """Strip any citation URLs not present in the retrieved chunks."""
    allowed = {c.source_url: c for c in retrieved}
    validated_actions = []
    for idx, action in enumerate(plan.get("actions", [])):
        url = action.get("source_url")
        chunk = allowed.get(url) if isinstance(url, str) else None
        sources = (
            [
                {
                    "title": chunk.source_title,
                    "url": chunk.source_url,
                    "excerpt": chunk.content[:180],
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
