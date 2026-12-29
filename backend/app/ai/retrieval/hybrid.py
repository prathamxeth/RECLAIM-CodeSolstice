import re
from app.ai.rag.chunker import KnowledgeChunk, load_curated_chunks

_STOPWORDS = {
    "i",
    "my",
    "the",
    "a",
    "an",
    "and",
    "or",
    "to",
    "in",
    "on",
    "of",
    "is",
    "was",
    "what",
    "should",
    "do",
    "if",
    "cannot",
    "can",
}

_SCENARIO_KEYWORDS: dict[str, set[str]] = {
    "lost-phone": {"phone", "mobile", "sim", "imei", "ceir", "upi", "iphone", "android"},
    "laptop-crash": {"laptop", "computer", "crash", "crashed", "assignment", "deadline", "document", "file"},
    "missed-train": {"train", "irctc", "tdr", "railway", "railways", "station", "ticket"},
}


def _tokenize(text: str) -> set[str]:
    tokens = set(re.findall(r"[a-z0-9]+", text.lower()))
    return tokens - _STOPWORDS


def infer_scenario(text: str) -> str | None:
    """Infer the primary recovery scenario from situation text."""
    tokens = _tokenize(text)
    best_scenario: str | None = None
    best_hits = 0
    for scenario, keywords in _SCENARIO_KEYWORDS.items():
        hits = len(tokens & keywords)
        if hits > best_hits:
            best_hits = hits
            best_scenario = scenario
    return best_scenario


def retrieve_relevant_chunks(
    query: str,
    top_k: int = 3,
    chunks: list[KnowledgeChunk] | None = None,
    scenario_hint: str | None = None,
    min_score: float = 0.08,
) -> list[KnowledgeChunk]:
    """Context-aware keyword-overlap and scenario-boosted retrieval."""
    pool = chunks if chunks is not None else load_curated_chunks()
    q_tokens = _tokenize(query)
    if not q_tokens:
        return []

    inferred = scenario_hint or infer_scenario(query)
    scored: list[tuple[float, KnowledgeChunk]] = []

    for chunk in pool:
        c_tokens = _tokenize(f"{chunk.scenario} {chunk.source_title} {chunk.content}")
        overlap = len(q_tokens & c_tokens)
        if overlap == 0:
            continue
        base_score = overlap / max(len(q_tokens), 1)
        boost = 0.35 if (inferred and chunk.scenario == inferred) else 0.0
        total = base_score + boost
        if total >= min_score:
            scored.append((total, chunk))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [chunk for _, chunk in scored[:top_k]]
