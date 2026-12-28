# Architecture — RECLAIM (CodeSolstice)

## Overview
RECLAIM is a mobile-first Progressive Web App (PWA) with an integrated recovery dashboard, built for CodeSolstice NSUT Round 2 (Theme 04 — Worst Day Ever).

## System Components (Phase 01 Foundation)
- **Frontend (`frontend/`)**: Next.js (App Router), TypeScript, Tailwind CSS, ESLint, Prettier, PWA-ready architecture.
- **Backend (`backend/`)**: Python 3.12, FastAPI, Pydantic, SQLAlchemy, Alembic, Uvicorn, Pytest.
- **Database (`docker-compose.yml`)**: PostgreSQL 16 with `pgvector` extension.
- **AI / RAG (`backend/app/ai/`)**: Modular placeholders for `rag/`, `retrieval/`, `prompts/`, `providers/`, and `guardrails/` (provider-independent LLM API architecture; no provider integrated in Phase 01).
