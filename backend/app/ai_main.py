from fastapi import FastAPI
from app.api.ai_rag import router as ai_rag_router

app = FastAPI(
    title="RECLAIM — AI/RAG Service",
    version="0.1.0",
)

app.include_router(ai_rag_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "reclaim-ai-rag"}
