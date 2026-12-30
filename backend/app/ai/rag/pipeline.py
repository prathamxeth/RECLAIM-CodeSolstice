import logging
from collections.abc import AsyncIterator
import httpx
from app.ai.guardrails.validator import validate_citations
from app.ai.providers.gemini import generate_follow_up_answer, generate_structured_plan
from app.ai.rag.classifier import classify_situation
from app.ai.retrieval.hybrid import retrieve_relevant_chunks

logger = logging.getLogger(__name__)


async def run_rag_stream(situation: str) -> AsyncIterator[dict]:
    """Yield real observable RAG stage events for SSE streaming."""
    classification = classify_situation(situation)
    yield {
        "stage": "understanding",
        "message": "Interpreting the reported situation.",
        "category": classification.primary_category,
        "urgency": classification.urgency,
        "safety_concern": classification.safety_concern,
    }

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


async def converse_turn(
    situation: str,
    latest_message: str,
    completed_actions: list[str] | None = None,
    blocked_actions: list[str] | None = None,
    language: str = "en",
) -> dict:
    """Execute a context-aware conversational recovery turn."""
    classification = classify_situation(f"{situation} {latest_message}")
    chunks = retrieve_relevant_chunks(f"{situation} {latest_message}", top_k=3)
    context_blocks = [
        f"- [{c.source_title}]({c.source_url}) ({c.publisher}): {c.content}"
        for c in chunks
    ]
    raw = await generate_follow_up_answer(
        situation=situation,
        question=latest_message,
        context_blocks=context_blocks,
    )
    allowed = {c.source_url: c for c in chunks}
    citations = [
        {"title": allowed[u].source_title, "url": u, "excerpt": allowed[u].content[:180]}
        for u in raw.get("cited_urls", [])
        if u in allowed
    ]
    needs_replan = bool(blocked_actions)
    return {
        "acknowledgment": (
            "I hear you. Let's focus on what's safest right now."
            if classification.safety_concern
            else "Got it. Let's take the next step from here."
        ),
        "response": raw.get("answer", ""),
        "clarification_question": None,
        "suggested_next_action": None,
        "citations": citations,
        "needs_replan": needs_replan,
        "ask_resolution_confirm": False,
        "category": classification.primary_category,
        "urgency": classification.urgency,
        "safety_concern": classification.safety_concern,
        "language": language,
    }
