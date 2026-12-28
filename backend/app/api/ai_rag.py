import json
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.ai.rag.pipeline import run_rag_stream

router = APIRouter(prefix="/api/v1/ai", tags=["ai-rag"])


class AnalyzeRequest(BaseModel):
    situation: str = Field(..., min_length=3, max_length=2000)


@router.get("/health")
def ai_health() -> dict[str, str]:
    return {"status": "ok", "service": "reclaim-ai-rag"}


@router.post("/analyze")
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


@router.post("/analyze/stream")
async def analyze_stream(payload: AnalyzeRequest) -> StreamingResponse:
    async def event_generator():
        async for event in run_rag_stream(payload.situation):
            yield f"data: {json.dumps(event)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")
