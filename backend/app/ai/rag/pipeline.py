import logging
from collections.abc import AsyncIterator
import httpx
from app.ai.guardrails.validator import validate_citations
from app.ai.providers.gemini import generate_structured_plan
from app.ai.retrieval.hybrid import retrieve_relevant_chunks

logger = logging.getLogger(__name__)


async def run_rag_stream(situation: str) -> AsyncIterator[dict]:
    """Yield real observable RAG stage events for SSE streaming."""
    yield {"stage": "understanding", "message": "Interpreting the reported situation."}

    yield {"stage": "retrieving", "message": "Retrieving relevant knowledge chunks."}
    chunks = retrieve_relevant_chunks(situation, top_k=3)
    if not chunks:
        yield {
            "stage": "unavailable",
            "message": "No verified guidance matched this situation.",
        }
        return

    yield {"stage": "grounding", "message": "Connecting retrieved sources with the situation."}
    context_blocks = [
        f"- [{c.source_title}]({c.source_url}) ({c.publisher}): {c.content}"
        for c in chunks
    ]

    yield {"stage": "planning", "message": "Organizing prioritized recovery actions."}
    try:
        raw_plan = await generate_structured_plan(situation, context_blocks)
        validated = validate_citations(raw_plan, chunks)
        yield {"stage": "ready", "plan": validated}
    except httpx.HTTPStatusError as exc:
        logger.warning("RAG generation failed with upstream HTTP %s", exc.response.status_code)
        yield {
            "stage": "unavailable",
            "message": "AI generation service is currently unavailable.",
        }
    except Exception as exc:
        logger.warning("RAG generation failed: %s", type(exc).__name__)
        yield {
            "stage": "unavailable",
            "message": "AI generation service is currently unavailable.",
        }
