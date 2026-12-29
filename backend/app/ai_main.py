import logging
from dotenv import load_dotenv
from fastapi import FastAPI
from app.api.ai_rag import router as ai_rag_router

load_dotenv()
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

app = FastAPI(
    title="RECLAIM — AI/RAG Service",
    version="0.1.0",
)

app.include_router(ai_rag_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "reclaim-ai-rag"}
