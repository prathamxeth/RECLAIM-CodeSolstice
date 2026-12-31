import logging
from collections.abc import AsyncIterator
import httpx
from app.ai.guardrails.validator import validate_citations, validate_follow_up_citations
from app.ai.providers.gemini import (
    generate_follow_up_answer,
    generate_structured_plan,
    request_deadline_scope,
)
from app.ai.rag.classifier import classify_situation
from app.ai.retrieval.hybrid import retrieve_hybrid_chunks
from app.ai.retrieval.live_search import format_context_blocks

logger = logging.getLogger(__name__)


async def run_rag_stream(
    situation: str,
    *,
    replan_context: str | None = None,
) -> AsyncIterator[dict]:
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
    with request_deadline_scope():
        top_k = 5 if classification.secondary_categories else 3
        chunks, _live_status = await retrieve_hybrid_chunks(
            situation,
            top_k=top_k,
            category=classification.primary_category,
            secondary_categories=classification.secondary_categories,
        )
        if not chunks:
            if classification.safety_concern:
                yield {
                    "stage": "ready",
                    "plan": {
                        "title": "Immediate Safety Escalation",
                        "summary": (
                            "No verified portal-specific guidance could be retrieved right now. "
                            "Prioritize immediate personal safety: RECLAIM is not a replacement for "
                            "emergency services or healthcare professionals."
                        ),
                        "actions": [
                            {
                                "id": "1",
                                "title": "Contact emergency services (112) or healthcare help immediately",
                                "completed": False,
                                "explanation": (
                                    "Call 112 immediately if you face physical danger, a medical emergency, "
                                    "or urgent safety risk, and reach out to a trusted person nearby. "
                                    "Use 1930 / cybercrime.gov.in strictly for financial cyberfraud reporting."
                                ),
                                "sources": [],
                            }
                        ],
                    },
                }
                return
            yield {
                "stage": "unavailable",
                "message": "No verified guidance matched this situation.",
            }
            return

        yield {"stage": "grounding", "message": "Connecting retrieved sources with the situation."}
        context_blocks = format_context_blocks(chunks)
        if classification.safety_concern:
            context_blocks.append(
                "Safety Safeguard: Urgent safety or health concern detected. "
                "Place immediate emergency escalation (112 for physical/medical danger) first, "
                "do not delay safety guidance for clarification, and do not imply medical diagnosis."
            )
        if classification.secondary_categories:
            all_domains = [classification.primary_category, *classification.secondary_categories]
            context_blocks.append(
                "Active Problem Domains (address every domain; prioritize urgent safety and financial risks first): "
                + ", ".join(all_domains)
            )

        yield {"stage": "planning", "message": "Organizing prioritized recovery actions."}
        try:
            if replan_context:
                raw_plan = await generate_structured_plan(
                    situation,
                    context_blocks,
                    replan_context=replan_context,
                )
            else:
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
    history: list[dict[str, str]] | None = None,
    current_plan: dict | None = None,
    completed_actions: list[str] | None = None,
    blocked_actions: list[str] | None = None,
    constraints: list[str] | None = None,
    language: str = "en",
) -> dict:
    """Execute a context-aware conversational recovery turn with full multi-turn context."""
    combined_query = f"{situation} {latest_message}".strip()
    classification = classify_situation(combined_query)
    with request_deadline_scope():
        top_k = 5 if classification.secondary_categories else 3
        chunks, _live_status = await retrieve_hybrid_chunks(
            combined_query,
            top_k=top_k,
            category=classification.primary_category,
            secondary_categories=classification.secondary_categories,
        )

        context_blocks = format_context_blocks(chunks)
        if classification.safety_concern and not chunks:
            context_blocks.append(
                "Safety Safeguard: No verified external citations were retrieved. "
                "Acknowledge uncertainty rather than inventing URLs. Advise calling 112 for immediate "
                "physical or medical danger (AI is not a replacement for emergency/medical care), "
                "and keep 1930 strictly scoped to financial cyberfraud reporting."
            )
        if language and language.lower().startswith("hi"):
            context_blocks.append("Response Language Preference: Respond clearly in Hindi (Devanagari).")
        if classification.secondary_categories:
            all_domains = [classification.primary_category, *classification.secondary_categories]
            context_blocks.append(
                "Active Problem Domains (address every domain; prioritize urgent safety and financial risks first): "
                + ", ".join(all_domains)
            )
        if history:
            recent = "\n".join(f"{m.get('role', 'user')}: {m.get('content', '')}" for m in history[-6:])
            context_blocks.append(f"Conversation History:\n{recent}")
        if completed_actions:
            context_blocks.append(f"Completed Milestones: {', '.join(completed_actions)}")
        if blocked_actions:
            context_blocks.append(f"Blocked Milestones: {', '.join(blocked_actions)}")
        if constraints:
            context_blocks.append(f"User Constraints: {', '.join(constraints)}")
        if current_plan and current_plan.get("summary"):
            context_blocks.append(f"Current Plan Summary: {current_plan['summary']}")

        raw = await generate_follow_up_answer(
            situation=situation,
            question=latest_message,
            context_blocks=context_blocks,
        )
    validated_citations = validate_follow_up_citations(raw, chunks)
    citations = validated_citations["sources"]
    lower_msg = latest_message.lower()
    needs_replan = bool(blocked_actions) or any(
        kw in lower_msg
        for kw in (
            "didn't work",
            "did not work",
            "failed",
            "cannot access",
            "can't access",
            "blocked",
            "rejected",
            "expired",
        )
    )
    needs_resolution_confirmation = any(
        kw in lower_msg for kw in ("resolved", "fixed", "sorted", "all done")
    )
    clarification_question: str | None = None
    if not classification.safety_concern:
        if classification.primary_category == "scholarships_exams_applications" and "payment" in lower_msg:
            clarification_question = (
                "Which portal or payment method failed, and do you have a transaction reference?"
            )
        elif classification.primary_category == "financial_banking" and not any(
            kw in lower_msg for kw in ("reference", "utr", "crn", "ticket")
        ):
            clarification_question = (
                "Have you received a bank complaint/reference number or frozen the affected account/UPI yet?"
            )

    suggested_next_action: str | None = None
    if needs_replan:
        suggested_next_action = (
            f"Try alternative channel via {chunks[0].source_title}"
            if chunks
            else "Try an alternative official channel or contact the support helpline directly."
        )

    return {
        "acknowledgment": (
            "I hear you. Let's focus on what's safest right now."
            if classification.safety_concern
            else "Got it. Let's take the next step from here."
        ),
        "response": raw.get("answer", ""),
        "clarification_question": clarification_question,
        "suggested_next_action": suggested_next_action,
        "citations": citations,
        "needs_replan": needs_replan,
        "needs_resolution_confirmation": needs_resolution_confirmation,
        "ask_resolution_confirm": needs_resolution_confirmation,
        "category": classification.primary_category,
        "urgency": classification.urgency,
        "safety_concern": classification.safety_concern,
        "language": language,
    }
