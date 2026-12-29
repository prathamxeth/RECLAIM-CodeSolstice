import re
from app.ai.rag.chunker import KnowledgeChunk, load_curated_chunks

_STOPWORDS = {"i", "my", "the", "a", "an", "and", "or", "to", "in", "on", "of", "is", "was"}


def _tokenize(text: str) -> set[str]:
    tokens = set(re.findall(r"[a-z0-9]+", text.lower()))
    return tokens - _STOPWORDS


def retrieve_relevant_chunks(
    query: str,
    top_k: int = 3,
    chunks: list[KnowledgeChunk] | None = None,
) -> list[KnowledgeChunk]:
    """Hybrid keyword-overlap and scenario-boosted retrieval."""
    pool = chunks if chunks is not None else load_curated_chunks()
    q_tokens = _tokenize(query)
    if not q_tokens:
        return []

    scored: list[tuple[float, KnowledgeChunk]] = []
    for chunk in pool:
        c_tokens = _tokenize(f"{chunk.scenario} {chunk.source_title} {chunk.content}")
        overlap = len(q_tokens & c_tokens)
        if overlap == 0:
            continue
        score = overlap / max(len(q_tokens), 1)
        scored.append((score, chunk))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [chunk for _, chunk in scored[:top_k]]
