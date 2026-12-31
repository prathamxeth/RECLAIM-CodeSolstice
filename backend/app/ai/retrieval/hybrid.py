from dataclasses import replace
import re
from app.ai.providers.gemini import get_remaining_request_budget
from app.ai.rag.chunker import KnowledgeChunk, load_curated_chunks
from app.ai.retrieval.live_search import (
    _CURATED_CATEGORIES,
    LiveSearchConfig,
    LiveSearchProvider,
    LiveSearchResult,
    evidences_to_knowledge_chunks,
    get_live_search_provider,
    sanitize_search_query,
    should_trigger_live_search,
)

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
    "lost-phone": {"phone", "mobile", "sim", "imei", "ceir", "iphone", "android"},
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


_SCENARIO_ALLOWED_CATEGORIES: dict[str, set[str]] = {
    "lost-phone": {"digital_device_recovery"},
    "laptop-crash": {"digital_device_recovery", "academic_difficulties"},
    "missed-train": {"travel_disruption"},
}


def _filter_irrelevant_curated_chunks(
    curated: list[KnowledgeChunk],
    *,
    category: str | None,
    secondary_categories: list[str] | None,
) -> list[KnowledgeChunk]:
    """Keep only curated chunks whose scenario aligns with active problem domains."""
    active_domains = {c for c in [category, *(secondary_categories or [])] if c}
    if not active_domains:
        return curated
    filtered: list[KnowledgeChunk] = []
    for chunk in curated:
        allowed_cats = _SCENARIO_ALLOWED_CATEGORIES.get(chunk.scenario)
        if allowed_cats is not None and not (active_domains & allowed_cats):
            continue
        filtered.append(chunk)
    return filtered


async def retrieve_hybrid_chunks(
    query: str,
    *,
    top_k: int = 3,
    chunks: list[KnowledgeChunk] | None = None,
    scenario_hint: str | None = None,
    category: str | None = None,
    secondary_categories: list[str] | None = None,
    request_id: str | None = None,
    config: LiveSearchConfig | None = None,
    provider: LiveSearchProvider | None = None,
    min_synthesis_budget_seconds: float = 12.0,
) -> tuple[list[KnowledgeChunk], LiveSearchResult]:
    """Combine curated RAG retrieval with bounded, opt-in live search grounding."""
    raw_curated = retrieve_relevant_chunks(
        query,
        top_k=top_k,
        chunks=chunks,
        scenario_hint=scenario_hint,
    )
    curated = _filter_irrelevant_curated_chunks(
        raw_curated,
        category=category,
        secondary_categories=secondary_categories,
    )
    cfg = config or LiveSearchConfig.from_env()
    if not cfg.enabled or cfg.max_requests_per_turn < 1:
        return curated, LiveSearchResult(status="disabled", requests_made=0)

    if not should_trigger_live_search(
        curated,
        query,
        category=category,
        secondary_categories=secondary_categories,
    ):
        return curated, LiveSearchResult(status="skipped_curated_sufficient", requests_made=0)

    remaining_budget = get_remaining_request_budget()
    if remaining_budget is not None:
        search_budget = remaining_budget - max(0.0, min_synthesis_budget_seconds)
        if search_budget < 1.5:
            return curated, LiveSearchResult(status="skipped_budget_insufficient", requests_made=0)
        cfg = replace(cfg, timeout_seconds=min(cfg.timeout_seconds, search_budget))

    active_provider = provider or get_live_search_provider(cfg)
    if active_provider is None:
        return curated, LiveSearchResult(status="disabled", requests_made=0)

    safe_query = sanitize_search_query(
        query,
        category=category,
        secondary_categories=secondary_categories,
    )
    if not safe_query:
        return curated, LiveSearchResult(status="no_results", requests_made=0)

    live_res = await active_provider.search(
        safe_query,
        max_results=cfg.max_results,
        request_id=request_id,
    )
    if live_res.status != "ok" or not live_res.evidences:
        return curated, live_res

    curated_urls = {c.source_url for c in curated}
    live_chunks = [
        c
        for c in evidences_to_knowledge_chunks(live_res.evidences)
        if c.source_url not in curated_urls
    ]
    if category and category not in _CURATED_CATEGORIES and live_chunks:
        merged = (live_chunks + curated)[: top_k + cfg.max_results]
    else:
        merged = (curated + live_chunks)[: top_k + cfg.max_results]
    return merged, live_res
