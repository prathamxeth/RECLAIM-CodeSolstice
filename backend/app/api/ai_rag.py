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


class PlanAdapterRequest(BaseModel):
    situation: str = Field(..., min_length=1, max_length=4000)
    context: dict[str, Any] | None = None
    additional_notes: str | None = None


class ReplanAdapterRequest(PlanAdapterRequest):
    completed_actions: list[str] = Field(default_factory=list)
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
    async for event in run_rag_stream(payload.situation):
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


@router.post("/plan")
async def plan_adapter(
    payload: PlanAdapterRequest,
    x_api_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    _verify_service_key(x_api_key, authorization)
    query = payload.situation
    if payload.additional_notes:
        query = f"{query}\nNotes: {payload.additional_notes}"
    return await analyze_once(AnalyzeRequest(situation=query))


@router.post("/replan")
async def replan_adapter(
    payload: ReplanAdapterRequest,
    x_api_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    _verify_service_key(x_api_key, authorization)
    parts = [payload.situation]
    if payload.reason:
        parts.append(f"Outcome / Reason for replan: {payload.reason}")
    if payload.new_constraints:
        parts.append(f"Active Constraints (adapt around these): {payload.new_constraints}")
    if payload.completed_actions:
        parts.append(
            f"Already completed (do not repeat): {', '.join(payload.completed_actions)}"
        )
    return await analyze_once(AnalyzeRequest(situation="\n".join(parts)))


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
        chunks, _live_status = await retrieve_hybrid_chunks(
            combined_query,
            top_k=3,
            scenario_hint=scenario_hint,
            category=classification.primary_category,
        )
        if not chunks:
            raise HTTPException(status_code=503, detail="ai_service_unavailable")

        context_blocks = format_context_blocks(chunks)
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
