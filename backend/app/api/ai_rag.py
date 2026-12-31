import json
import os
from typing import Any
from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.ai.guardrails.validator import validate_follow_up_citations
from app.ai.providers.gemini import generate_follow_up_answer, request_deadline_scope
from app.ai.rag.classifier import classify_situation
from app.ai.rag.pipeline import run_rag_stream
from app.ai.retrieval.hybrid import infer_scenario, retrieve_hybrid_chunks
from app.ai.retrieval.live_search import format_context_blocks

router = APIRouter(tags=["ai-rag"])


class AnalyzeRequest(BaseModel):
    situation: str = Field(..., min_length=3, max_length=2000)
    replan_context: str | None = Field(default=None, max_length=4000)


class PlanAdapterRequest(BaseModel):
    situation: str = Field(..., min_length=1, max_length=4000)
    context: dict[str, Any] | None = None
    additional_notes: str | None = None


class ReplanAdapterRequest(PlanAdapterRequest):
    completed_actions: list[str] = Field(default_factory=list)
    helpful_actions: list[str] = Field(default_factory=list)
    unhelpful_actions: list[str] = Field(default_factory=list)
    failed_actions: list[str] = Field(default_factory=list)
    blocked_actions: list[str | dict[str, Any]] = Field(default_factory=list)
    skipped_actions: list[str] = Field(default_factory=list)
    user_feedback: str | None = Field(default=None, max_length=2000)
    reason: str | None = None
    new_constraints: str | None = None


class FollowUpAdapterRequest(BaseModel):
    situation: str = Field(..., min_length=1, max_length=4000)
    context: dict[str, Any] | None = None
    question: str = Field(..., min_length=1, max_length=2000)
    latest_plan: dict[str, Any] | None = None


def _verify_service_key(x_api_key: str | None, authorization: str | None) -> None:
    expected = os.getenv("AI_SERVICE_API_KEY", "").strip()
    if not expected:
        return
    bearer = (
        authorization.removeprefix("Bearer ").strip()
        if authorization and authorization.startswith("Bearer ")
        else None
    )
    if x_api_key != expected and bearer != expected:
        raise HTTPException(status_code=401, detail="Invalid AI service key")


@router.get("/api/v1/ai/health")
def ai_health() -> dict[str, str]:
    return {"status": "ok", "service": "reclaim-ai-rag"}


@router.post("/api/v1/ai/analyze")
async def analyze_once(payload: AnalyzeRequest) -> dict:
    final_event: dict | None = None
    async for event in run_rag_stream(
        payload.situation,
        replan_context=payload.replan_context,
    ):
        final_event = event

    if not final_event or final_event.get("stage") == "unavailable":
        raise HTTPException(
            status_code=503,
            detail=final_event.get("message", "ai_service_unavailable")
            if final_event
            else "ai_service_unavailable",
        )
    return final_event["plan"]


@router.post("/api/v1/ai/analyze/stream")
async def analyze_stream(payload: AnalyzeRequest) -> StreamingResponse:
    async def event_generator():
        async for event in run_rag_stream(payload.situation):
            yield f"data: {json.dumps(event)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


def _format_personalisation_context(
    context: dict[str, Any] | None,
    additional_notes: str | None = None,
) -> str | None:
    lines: list[str] = []
    if isinstance(context, dict):
        resources = context.get("available_resources")
        if isinstance(resources, list) and resources:
            lines.append("Available resources: " + ", ".join(str(r).strip()[:120] for r in resources if str(r).strip()))
        constraints = context.get("constraints")
        if isinstance(constraints, list) and constraints:
            lines.append("User constraints: " + ", ".join(str(c).strip()[:120] for c in constraints if str(c).strip()))
        deadline = context.get("deadline")
        if deadline:
            lines.append(f"Deadline: {str(deadline).strip()[:80]}")
        answers = context.get("clarification_answers")
        if isinstance(answers, dict) and answers:
            pairs = [f"{str(k)[:60]}={str(v)[:120]}" for k, v in answers.items() if v is not None]
            if pairs:
                lines.append("Clarification answers: " + "; ".join(pairs))
    if additional_notes and additional_notes.strip():
        lines.append(f"Additional user notes: {additional_notes.strip()[:500]}")
    return "\n".join(lines)[:2000] if lines else None


@router.post("/plan")
async def plan_adapter(
    payload: PlanAdapterRequest,
    x_api_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    _verify_service_key(x_api_key, authorization)
    personalisation = _format_personalisation_context(payload.context, payload.additional_notes)
    return await analyze_once(
        AnalyzeRequest(
            situation=payload.situation[:2000],
            replan_context=personalisation,
        )
    )


def _format_blocked_items(items: list[str | dict[str, Any]]) -> list[str]:
    formatted: list[str] = []
    for item in items:
        if isinstance(item, dict):
            title = str(item.get("title") or "").strip()[:160]
            reason = str(item.get("reason") or item.get("blocked_reason") or "").strip()[:240]
            if title and reason:
                formatted.append(f"{title} (reason: {reason})")
            elif title:
                formatted.append(title)
        elif isinstance(item, str) and item.strip():
            formatted.append(item.strip()[:240])
    return formatted


@router.post("/replan")
async def replan_adapter(
    payload: ReplanAdapterRequest,
    x_api_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    _verify_service_key(x_api_key, authorization)
    outcome_lines: list[str] = []
    if payload.reason:
        outcome_lines.append(f"Outcome / Reason for replan: {payload.reason.strip()[:400]}")
    if payload.new_constraints:
        outcome_lines.append(
            f"Active Constraints (adapt around these): {payload.new_constraints.strip()[:400]}"
        )
    if payload.completed_actions:
        outcome_lines.append(
            f"Already completed (do not repeat): {', '.join(a.strip()[:160] for a in payload.completed_actions if a.strip())}"
        )
    if payload.helpful_actions:
        outcome_lines.append(
            f"Helpful actions: {', '.join(a.strip()[:160] for a in payload.helpful_actions if a.strip())}"
        )
    if payload.unhelpful_actions:
        outcome_lines.append(
            f"Unhelpful actions (replace with better alternatives): {', '.join(a.strip()[:160] for a in payload.unhelpful_actions if a.strip())}"
        )
    if payload.failed_actions:
        outcome_lines.append(
            f"Failed actions (do not repeat unchanged): {', '.join(a.strip()[:160] for a in payload.failed_actions if a.strip())}"
        )
    blocked_fmt = _format_blocked_items(payload.blocked_actions)
    if blocked_fmt:
        outcome_lines.append(
            f"Blocked actions and reasons (provide alternatives): {'; '.join(blocked_fmt)}"
        )
    if payload.skipped_actions:
        outcome_lines.append(
            f"Skipped actions (do not repeat unchanged): {', '.join(a.strip()[:160] for a in payload.skipped_actions if a.strip())}"
        )
    feedback = (payload.user_feedback or payload.additional_notes or "").strip()[:800]
    if feedback:
        outcome_lines.append(f"User feedback: {feedback}")

    replan_context = "\n".join(outcome_lines)[:3800] if outcome_lines else None
    return await analyze_once(
        AnalyzeRequest(
            situation=payload.situation[:2000],
            replan_context=replan_context,
        )
    )


@router.post("/follow-up")
async def follow_up_adapter(
    payload: FollowUpAdapterRequest,
    x_api_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    _verify_service_key(x_api_key, authorization)
    combined_query = f"{payload.situation} {payload.question}".strip()
    scenario_hint = infer_scenario(payload.situation)
    classification = classify_situation(combined_query)
    with request_deadline_scope():
        top_k = 5 if classification.secondary_categories else 3
        chunks, _live_status = await retrieve_hybrid_chunks(
            combined_query,
            top_k=top_k,
            scenario_hint=scenario_hint,
            category=classification.primary_category,
            secondary_categories=classification.secondary_categories,
        )
        if not chunks:
            raise HTTPException(status_code=503, detail="ai_service_unavailable")

        context_blocks = format_context_blocks(chunks)
        personalisation = _format_personalisation_context(payload.context)
        if personalisation:
            context_blocks.append(f"Personalisation Context:\n{personalisation}")
        try:
            raw = await generate_follow_up_answer(
                payload.situation, payload.question, context_blocks
            )
            return validate_follow_up_citations(raw, chunks)
        except Exception:
            raise HTTPException(status_code=503, detail="ai_service_unavailable")


class ConverseRequest(BaseModel):
    situation: str = Field(min_length=1, max_length=4000)
    latest_message: str = Field(min_length=1, max_length=2000)
    history: list[dict[str, str]] = Field(default_factory=list)
    current_plan: dict | None = None
    completed_actions: list[str] = Field(default_factory=list)
    blocked_actions: list[str] = Field(default_factory=list)
    constraints: list[str] = Field(default_factory=list)
    language: str = Field(default="en", min_length=2, max_length=16)


@router.post("/converse")
async def ai_service_converse(
    payload: ConverseRequest,
    x_api_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    """Context-aware multi-turn conversational recovery endpoint."""
    _verify_service_key(x_api_key, authorization)
    from app.ai.rag.pipeline import converse_turn

    return await converse_turn(
        situation=payload.situation,
        latest_message=payload.latest_message,
        history=payload.history,
        current_plan=payload.current_plan,
        completed_actions=payload.completed_actions,
        blocked_actions=payload.blocked_actions,
        constraints=payload.constraints,
        language=payload.language,
    )
