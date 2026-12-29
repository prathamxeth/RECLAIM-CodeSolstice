import json
import os
from typing import Any

from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.ai.guardrails.validator import validate_follow_up_citations
from app.ai.providers.gemini import generate_follow_up_answer
from app.ai.rag.pipeline import run_rag_stream
from app.ai.retrieval.hybrid import infer_scenario, retrieve_relevant_chunks

router = APIRouter(tags=["ai-rag"])


class AnalyzeRequest(BaseModel):
    situation: str = Field(..., min_length=3, max_length=2000)


class PlanAdapterRequest(BaseModel):
    situation: str | dict[str, Any]
    context: dict[str, Any] | None = None
    additional_notes: str | None = None


class ReplanAdapterRequest(PlanAdapterRequest):
    completed_actions: list[str | dict[str, Any]] = Field(default_factory=list)
    reason: str | None = None
    new_constraints: str | list[str] | None = None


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


def _format_situation_query(
    situation: str | dict[str, Any],
    context: dict[str, Any] | None = None,
    additional_notes: str | None = None,
) -> str:
    if isinstance(situation, str):
        parts = [situation.strip()]
    else:
        title = str(situation.get("title") or "").strip()
        description = str(situation.get("description") or "").strip()
        category = str(situation.get("category") or "").strip()
        urgency = str(situation.get("urgency") or "").strip()
        parts = [p for p in (title, description) if p]
        meta = [
            f"category={category}" if category else "",
            f"urgency={urgency}" if urgency else "",
        ]
        meta_str = ", ".join(m for m in meta if m)
        if meta_str:
            parts.append(f"({meta_str})")

    if context:
        resources = context.get("available_resources")
        constraints = context.get("constraints")
        if resources:
            parts.append(f"Available resources: {resources}")
        if constraints:
            parts.append(f"Constraints: {constraints}")

    if additional_notes and additional_notes.strip():
        parts.append(f"Notes: {additional_notes.strip()}")

    return "\n".join(parts).strip()


def _format_completed_actions(items: list[str | dict[str, Any]]) -> list[str]:
    titles: list[str] = []
    for item in items:
        if isinstance(item, str) and item.strip():
            titles.append(item.strip())
        elif isinstance(item, dict):
            title = str(item.get("title") or "").strip()
            if title:
                titles.append(title)
    return titles


def _normalize_adapter_plan(plan: dict[str, Any]) -> dict[str, Any]:
    """Ensure /plan and /replan responses satisfy both UI and RemoteHTTPAIService."""
    normalized_actions = []
    for idx, action in enumerate(plan.get("actions", [])):
        explanation = str(
            action.get("explanation") or action.get("description") or ""
        ).strip()
        normalized_actions.append(
            {
                **action,
                "description": explanation,
                "priority": str(action.get("priority") or "medium").strip(),
                "position": int(action.get("position", idx)),
            }
        )
    return {
        **plan,
        "actions": normalized_actions,
    }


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
    query = _format_situation_query(
        payload.situation, payload.context, payload.additional_notes
    )
    if len(query) < 3:
        raise HTTPException(status_code=422, detail="Situation description is too short")
    plan = await analyze_once(AnalyzeRequest(situation=query[:2000]))
    return _normalize_adapter_plan(plan)


@router.post("/replan")
async def replan_adapter(
    payload: ReplanAdapterRequest,
    x_api_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    _verify_service_key(x_api_key, authorization)
    base_query = _format_situation_query(
        payload.situation, payload.context, payload.additional_notes
    )
    parts = [base_query] if base_query else []
    if payload.reason and payload.reason.strip():
        parts.append(f"Reason: {payload.reason.strip()}")
    if payload.new_constraints:
        constraints_text = (
            ", ".join(str(c) for c in payload.new_constraints)
            if isinstance(payload.new_constraints, list)
            else str(payload.new_constraints)
        )
        if constraints_text.strip():
            parts.append(f"Constraints: {constraints_text.strip()}")
    completed = _format_completed_actions(payload.completed_actions)
    if completed:
        parts.append(f"Already completed: {', '.join(completed)}")

    combined = "\n".join(parts).strip()
    if len(combined) < 3:
        raise HTTPException(status_code=422, detail="Replan context is too short")
    plan = await analyze_once(AnalyzeRequest(situation=combined[:2000]))
    return _normalize_adapter_plan(plan)


@router.post("/follow-up")
async def follow_up_adapter(
    payload: FollowUpAdapterRequest,
    x_api_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    _verify_service_key(x_api_key, authorization)
    scenario_hint = infer_scenario(payload.situation)
    chunks = retrieve_relevant_chunks(
        f"{payload.situation} {payload.question}",
        top_k=3,
        scenario_hint=scenario_hint,
    )
    if not chunks:
        raise HTTPException(status_code=503, detail="ai_service_unavailable")

    context_blocks = [
        f"- [{c.source_title}]({c.source_url}) ({c.publisher}): {c.content}"
        for c in chunks
    ]
    try:
        raw = await generate_follow_up_answer(
            payload.situation, payload.question, context_blocks
        )
        return validate_follow_up_citations(raw, chunks)
    except Exception:
        raise HTTPException(status_code=503, detail="ai_service_unavailable")
